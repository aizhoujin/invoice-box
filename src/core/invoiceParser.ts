import type { InvoiceRecord, InvoiceStats } from '../types/invoice'

function parseMoney(raw: string | undefined): number {
  if (!raw) return 0
  const cleaned = raw.replace(/[,，\s¥￥]/g, '')
  const val = Number.parseFloat(cleaned)
  return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0
}

function normalizeDate(raw: string): string {
  const cnMatch = raw.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/)
  if (cnMatch) {
    const [, y, m, d] = cnMatch
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  const isoMatch = raw.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (isoMatch) {
    const [, y, m, d] = isoMatch
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  return ''
}

function detectInvoiceType(compactText: string): string {
  if (/电子发票[（(]增值税专用发票[）)]/.test(compactText)) {
    return '电子发票（增值税专用发票）'
  }
  if (/电子发票[（(]普通发票[）)]/.test(compactText)) {
    return '电子发票（普通发票）'
  }
  if (/增值税电子专用发票/.test(compactText)) {
    return '增值税电子专用发票'
  }
  if (/增值税电子普通发票/.test(compactText)) {
    return '增值税电子普通发票'
  }
  if (/铁路电子客票/.test(compactText)) {
    return '铁路电子客票'
  }
  if (/航空运输电子客票行程单/.test(compactText)) {
    return '航空运输电子客票行程单'
  }
  if (/电子发票/.test(compactText)) {
    return '电子发票'
  }
  return '未知票种'
}

function cleanPartyName(raw: string): string {
  return raw
    .replace(
      /(统一社会信用代码|纳税人识别号|开户行及账号|地址、电话|购买方信息|销售方信息).*$/u,
      '',
    )
    .replace(/[：:\s]+$/u, '')
    .replace(/^[：:\s]+/u, '')
    .trim()
}

function extractParties(text: string): {
  buyerName: string
  buyerTaxId: string
  sellerName: string
  sellerTaxId: string
} {
  // 匹配“名 称：xxx”或“名称：xxx”
  const nameMatches = [...text.matchAll(/名\s*称\s*[：:]\s*([^\n\r]+)/gu)]
    .map((m) => cleanPartyName(m[1] ?? ''))
    .filter((v) => v.length > 0)

  // 匹配税号 / 统一社会信用代码（15-20位字母数字）
  const taxMatches = [
    ...text.matchAll(
      /(?:统一社会信用代码\s*\/?\s*纳税人识别号|纳税人识别号|统一社会信用代码)\s*[：:]\s*([0-9A-Z]{15,20})/giu,
    ),
  ].map((m) => (m[1] ?? '').toUpperCase())

  return {
    buyerName: nameMatches[0] ?? '',
    sellerName: nameMatches[1] ?? '',
    buyerTaxId: taxMatches[0] ?? '',
    sellerTaxId: taxMatches[1] ?? '',
  }
}

function extractItemSummary(text: string): string {
  const starred = [...text.matchAll(/\*[^*\n\r]{1,20}\*[^\s\n\r]{1,36}/gu)].map((m) => m[0].trim())
  if (starred.length > 0) {
    const unique = [...new Set(starred)]
    return unique.slice(0, 3).join('；')
  }
  return ''
}

function extractAmounts(text: string): {
  amountExcludingTax: number
  taxAmount: number
  totalAmount: number
} {
  // 1. 价税合计（小写）
  const totalMatch =
    text.match(/[（(]\s*小\s*写\s*[）)]\s*[¥￥]?\s*([0-9,]+\.\d{2})/u) ??
    text.match(/价\s*税\s*合\s*计[^\n\r]*?[¥￥]\s*([0-9,]+\.\d{2})/u) ??
    text.match(/票\s*价\s*[：:]?\s*[¥￥]?\s*([0-9,]+\.\d{2})/u)
  let totalAmount = parseMoney(totalMatch?.[1])

  // 2. 合计行：不含税金额 + 税额
  let amountExcludingTax = 0
  let taxAmount = 0

  const sumLineMatch = text.match(
    /合\s*计[^\n\r]*?[¥￥]\s*([0-9,]+\.\d{2})[^\n\r]*?[¥￥]\s*([0-9,]+\.\d{2})/u,
  )
  if (sumLineMatch) {
    amountExcludingTax = parseMoney(sumLineMatch[1])
    taxAmount = parseMoney(sumLineMatch[2])
  } else {
    const exemptSumMatch = text.match(/合\s*计[^\n\r]*?[¥￥]\s*([0-9,]+\.\d{2})/u)
    if (exemptSumMatch) {
      amountExcludingTax = parseMoney(exemptSumMatch[1])
      taxAmount = 0
    }
  }

  // 交叉补齐
  if (totalAmount === 0 && (amountExcludingTax > 0 || taxAmount > 0)) {
    totalAmount = Math.round((amountExcludingTax + taxAmount) * 100) / 100
  } else if (totalAmount > 0 && amountExcludingTax === 0 && taxAmount === 0) {
    amountExcludingTax = totalAmount
  } else if (totalAmount > 0 && amountExcludingTax > 0 && taxAmount === 0) {
    const diff = Math.round((totalAmount - amountExcludingTax) * 100) / 100
    if (diff > 0) {
      taxAmount = diff
    }
  }

  return { amountExcludingTax, taxAmount, totalAmount }
}

export function parseInvoiceText(params: {
  id: string
  fileName: string
  fileSize: number
  file: File | null
  rawText: string
}): InvoiceRecord {
  const { id, fileName, fileSize, file, rawText } = params
  const normalizedText = rawText.replace(/\r\n/g, '\n')
  const compactText = normalizedText.replace(/[ \t]+/g, '')

  const invoiceType = detectInvoiceType(compactText)

  // 发票号码：优先 20 位全电/数电发票号，其次 8 位传统电子发票号
  const numberMatch =
    normalizedText.match(/发\s*票\s*号\s*码\s*[：:]\s*(\d{20}|\d{8})/u) ??
    normalizedText.match(/\b(\d{20})\b/)
  const invoiceNumber = numberMatch?.[1] ?? ''

  // 发票代码（传统增值税电子发票 10-12 位）
  const codeMatch = normalizedText.match(/发\s*票\s*代\s*码\s*[：:]\s*(\d{10,12})/u)
  const invoiceCode = codeMatch?.[1] ?? ''

  // 开票日期
  const dateBlockMatch =
    normalizedText.match(/开\s*票\s*日\s*期\s*[：:]\s*([^\n\r]+)/u) ??
    normalizedText.match(/(\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日)/u)
  const issueDate = dateBlockMatch ? normalizeDate(dateBlockMatch[1] ?? dateBlockMatch[0]) : ''

  // 校验码
  const checkCodeMatch = normalizedText.match(/校\s*验\s*码\s*[：:]\s*([\d\s]{15,24})/u)
  const checkCode = checkCodeMatch?.[1]?.replace(/\s+/g, '') ?? ''

  // 购销双方
  const { buyerName, buyerTaxId, sellerName, sellerTaxId } = extractParties(normalizedText)

  // 商品/项目名称
  const itemSummary = extractItemSummary(normalizedText)

  // 金额、税额、价税合计
  const { amountExcludingTax, taxAmount, totalAmount } = extractAmounts(normalizedText)

  // 备注
  const remarksMatch = normalizedText.match(/备\s*注\s*[：:]\s*([^\n\r]{1,120})/u)
  const remarks = remarksMatch?.[1]?.trim() ?? ''

  const warnings: string[] = []
  if (!invoiceNumber) warnings.push('未识别到发票号码')
  if (!issueDate) warnings.push('未识别到开票日期')
  if (totalAmount <= 0) warnings.push('未识别到有效金额（可能是扫描图片型 PDF）')
  if (!sellerName) warnings.push('未识别到销售方名称')

  return {
    id,
    fileName,
    fileSize,
    file,
    invoiceType,
    invoiceNumber,
    invoiceCode,
    issueDate,
    buyerName,
    buyerTaxId,
    sellerName,
    sellerTaxId,
    itemSummary,
    amountExcludingTax,
    taxAmount,
    totalAmount,
    checkCode,
    remarks,
    status: warnings.length > 0 ? 'warning' : 'parsed',
    duplicateOfId: null,
    warnings,
    rawText: normalizedText,
  }
}

export function detectDuplicates(records: InvoiceRecord[]): InvoiceRecord[] {
  const seenByNumber = new Map<string, string>()
  const seenByFingerprint = new Map<string, string>()

  return records.map((record) => {
    if (record.status === 'error') {
      return { ...record, duplicateOfId: null }
    }

    let duplicateOfId: string | null = null

    if (record.invoiceNumber) {
      const existing = seenByNumber.get(record.invoiceNumber)
      if (existing) {
        duplicateOfId = existing
      } else {
        seenByNumber.set(record.invoiceNumber, record.id)
      }
    } else if (record.issueDate && record.totalAmount > 0 && record.sellerName) {
      const fp = `${record.issueDate}|${record.totalAmount.toFixed(2)}|${record.sellerName}`
      const existing = seenByFingerprint.get(fp)
      if (existing) {
        duplicateOfId = existing
      } else {
        seenByFingerprint.set(fp, record.id)
      }
    }

    if (duplicateOfId) {
      return {
        ...record,
        status: 'duplicate',
        duplicateOfId,
      }
    }

    return {
      ...record,
      status: record.warnings.length > 0 ? 'warning' : 'parsed',
      duplicateOfId: null,
    }
  })
}

export function computeInvoiceStats(records: InvoiceRecord[]): InvoiceStats {
  let validCount = 0
  let duplicateCount = 0
  let warningCount = 0
  let errorCount = 0
  let validAmountExcludingTax = 0
  let validTaxAmount = 0
  let validTotalAmount = 0

  for (const r of records) {
    if (r.status === 'duplicate') {
      duplicateCount += 1
      continue
    }
    if (r.status === 'error') {
      errorCount += 1
      continue
    }
    if (r.status === 'warning') {
      warningCount += 1
    }
    validCount += 1
    validAmountExcludingTax += r.amountExcludingTax
    validTaxAmount += r.taxAmount
    validTotalAmount += r.totalAmount
  }

  return {
    totalCount: records.length,
    validCount,
    duplicateCount,
    warningCount,
    errorCount,
    validAmountExcludingTax: Math.round(validAmountExcludingTax * 100) / 100,
    validTaxAmount: Math.round(validTaxAmount * 100) / 100,
    validTotalAmount: Math.round(validTotalAmount * 100) / 100,
  }
}
