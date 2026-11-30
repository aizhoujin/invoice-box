export type InvoiceStatus = 'parsed' | 'duplicate' | 'warning' | 'error'

export interface InvoiceRecord {
  id: string
  fileName: string
  fileSize: number
  file: File | null
  invoiceType: string
  invoiceNumber: string
  invoiceCode: string
  issueDate: string
  buyerName: string
  buyerTaxId: string
  sellerName: string
  sellerTaxId: string
  itemSummary: string
  amountExcludingTax: number
  taxAmount: number
  totalAmount: number
  checkCode: string
  remarks: string
  status: InvoiceStatus
  duplicateOfId: string | null
  warnings: string[]
  rawText: string
}

export type RenameTemplate =
  | 'date-amount-seller'
  | 'date-seller-amount'
  | 'seller-date-amount'
  | 'number-amount-seller'

export type LicenseTier = 'free' | 'personal' | 'pro'

export interface LicensePayload {
  v: 1
  tier: Exclude<LicenseTier, 'free'>
  id: string
  iat: string
}

export interface LicenseState {
  tier: LicenseTier
  code: string
  licenseId: string
  issuedAt: string
}

export interface InvoiceStats {
  totalCount: number
  validCount: number
  duplicateCount: number
  warningCount: number
  errorCount: number
  validAmountExcludingTax: number
  validTaxAmount: number
  validTotalAmount: number
}
