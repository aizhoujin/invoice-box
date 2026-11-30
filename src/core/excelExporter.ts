import * as XLSX from 'xlsx'
import type { InvoiceRecord } from '../types/invoice'
import { computeInvoiceStats } from './invoiceParser'

const STATUS_LABEL: Record<InvoiceRecord['status'], string> = {
  parsed: '正常',
  duplicate: '重复（已排除合计）',
  warning: '需核对',
  error: '解析失败',
}

export function exportInvoicesToExcel(records: InvoiceRecord[], excludeDuplicates: boolean): void {
  const exportRows = excludeDuplicates
    ? records.filter((r) => r.status !== 'duplicate')
    : records

  const stats = computeInvoiceStats(exportRows)

  const detailData = exportRows.map((r, index) => ({
    序号: index + 1,
    状态: STATUS_LABEL[r.status],
    开票日期: r.issueDate || '-',
    发票类型: r.invoiceType,
    发票号码: r.invoiceNumber || '-',
    发票代码: r.invoiceCode || '-',
    销售方名称: r.sellerName || '-',
    销售方税号: r.sellerTaxId || '-',
    购买方名称: r.buyerName || '-',
    项目摘要: r.itemSummary || '-',
    不含税金额: r.amountExcludingTax,
    税额: r.taxAmount,
    价税合计: r.totalAmount,
    原文件名: r.fileName,
    校验提醒: r.warnings.join('；') || '-',
  }))

  detailData.push({
    序号: exportRows.length + 1,
    状态: '有效票据合计',
    开票日期: '',
    发票类型: `共 ${stats.validCount} 张有效票据`,
    发票号码: '',
    发票代码: '',
    销售方名称: '',
    销售方税号: '',
    购买方名称: '',
    项目摘要: '',
    不含税金额: stats.validAmountExcludingTax,
    税额: stats.validTaxAmount,
    价税合计: stats.validTotalAmount,
    原文件名: '',
    校验提醒: stats.duplicateCount > 0 ? `已排除 ${stats.duplicateCount} 张重复发票` : '',
  })

  // 按月份统计表
  const monthMap = new Map<string, { count: number; amount: number; tax: number; total: number }>()
  for (const r of exportRows) {
    if (r.status === 'duplicate' || r.status === 'error') continue
    const month = r.issueDate ? r.issueDate.slice(0, 7) : '未识别月份'
    const curr = monthMap.get(month) ?? { count: 0, amount: 0, tax: 0, total: 0 }
    curr.count += 1
    curr.amount = Math.round((curr.amount + r.amountExcludingTax) * 100) / 100
    curr.tax = Math.round((curr.tax + r.taxAmount) * 100) / 100
    curr.total = Math.round((curr.total + r.totalAmount) * 100) / 100
    monthMap.set(month, curr)
  }

  const monthData = [...monthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, m]) => ({
      开票月份: month,
      有效票据张数: m.count,
      不含税金额合计: m.amount,
      税额合计: m.tax,
      价税合计: m.total,
    }))

  const workbook = XLSX.utils.book_new()
  const detailSheet = XLSX.utils.json_to_sheet(detailData)
  detailSheet['!cols'] = [
    { wch: 6 },
    { wch: 16 },
    { wch: 12 },
    { wch: 24 },
    { wch: 22 },
    { wch: 14 },
    { wch: 28 },
    { wch: 20 },
    { wch: 24 },
    { wch: 24 },
    { wch: 12 },
    { wch: 10 },
    { wch: 12 },
    { wch: 28 },
    { wch: 24 },
  ]
  XLSX.utils.book_append_sheet(workbook, detailSheet, '发票明细汇总')

  const monthSheet = XLSX.utils.json_to_sheet(monthData)
  monthSheet['!cols'] = [
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 12 },
    { wch: 14 },
  ]
  XLSX.utils.book_append_sheet(workbook, monthSheet, '按月汇总统计')

  const stamp = new Date().toISOString().slice(0, 10)
  XLSX.writeFile(workbook, `票据盒-电子发票报销汇总-${stamp}.xlsx`)
}
