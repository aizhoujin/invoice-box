import JSZip from 'jszip'
import type { InvoiceRecord, RenameTemplate } from '../types/invoice'

function sanitizeFilenamePart(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .replace(/\s+/g, '')
    .trim()
    .slice(0, 32)
  return cleaned || fallback
}

export function buildRenamedFilename(record: InvoiceRecord, template: RenameTemplate): string {
  const date = sanitizeFilenamePart(record.issueDate, '未知日期')
  const amount = record.totalAmount > 0 ? `${record.totalAmount.toFixed(2)}元` : '未知金额'
  const seller = sanitizeFilenamePart(record.sellerName, '未知销售方')
  const number = sanitizeFilenamePart(record.invoiceNumber, '无票号')

  switch (template) {
    case 'date-amount-seller':
      return `${date}-${amount}-${seller}.pdf`
    case 'date-seller-amount':
      return `${date}-${seller}-${amount}.pdf`
    case 'seller-date-amount':
      return `${seller}-${date}-${amount}.pdf`
    case 'number-amount-seller':
      return `${number}-${amount}-${seller}.pdf`
  }
}

export async function exportRenamedZip(
  records: InvoiceRecord[],
  template: RenameTemplate,
  excludeDuplicates: boolean,
): Promise<number> {
  const zip = new JSZip()
  const usedNames = new Map<string, number>()
  let packedCount = 0

  for (const record of records) {
    if (!record.file) continue
    if (excludeDuplicates && record.status === 'duplicate') continue

    const baseName = buildRenamedFilename(record, template)
    const count = usedNames.get(baseName) ?? 0
    usedNames.set(baseName, count + 1)

    const finalName =
      count === 0 ? baseName : baseName.replace(/\.pdf$/i, `(${count}).pdf`)

    const arrayBuffer = await record.file.arrayBuffer()
    zip.file(finalName, arrayBuffer)
    packedCount += 1
  }

  if (packedCount === 0) {
    return 0
  }

  const blob = await zip.generateAsync({ type: 'blob' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const stamp = new Date().toISOString().slice(0, 10)
  link.href = url
  link.download = `票据盒-批量重命名发票-${stamp}.zip`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)

  return packedCount
}
