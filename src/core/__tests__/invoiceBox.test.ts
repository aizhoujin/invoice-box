import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { computeInvoiceStats, detectDuplicates, parseInvoiceText } from '../invoiceParser'
import { verifyLicenseCode } from '../license'
import { createSampleInvoices } from '../sampleInvoices'
import { buildRenamedFilename } from '../zipExporter'

describe('电子发票解析与查重引擎', () => {
  it('能准确解析数电普通发票、数电专票和传统增值税电子发票并拦截重复票据', () => {
    const samples = createSampleInvoices()
    expect(samples).toHaveLength(4)

    const didi = samples[0]
    expect(didi.invoiceType).toBe('电子发票（普通发票）')
    expect(didi.invoiceNumber).toBe('26112000000182931042')
    expect(didi.issueDate).toBe('2026-11-18')
    expect(didi.sellerName).toBe('滴滴出行科技有限公司')
    expect(didi.amountExcludingTax).toBe(83.02)
    expect(didi.taxAmount).toBe(4.98)
    expect(didi.totalAmount).toBe(88)
    expect(didi.status).toBe('parsed')

    const hotel = samples[1]
    expect(hotel.invoiceType).toBe('电子发票（增值税专用发票）')
    expect(hotel.totalAmount).toBe(954)

    const dining = samples[2]
    expect(dining.invoiceType).toBe('增值税电子普通发票')
    expect(dining.invoiceCode).toBe('031002300111')
    expect(dining.invoiceNumber).toBe('58492013')
    expect(dining.totalAmount).toBe(666)

    const duplicated = samples[3]
    expect(duplicated.status).toBe('duplicate')
    expect(duplicated.duplicateOfId).toBe(didi.id)

    const stats = computeInvoiceStats(samples)
    expect(stats.validCount).toBe(3)
    expect(stats.duplicateCount).toBe(1)
    expect(stats.validTotalAmount).toBe(1708)
  })

  it('能清洗特殊字符并按模板生成合规重命名文件名', () => {
    const rec = parseInvoiceText({
      id: 'r1',
      fileName: 'raw.pdf',
      fileSize: 100,
      file: null,
      rawText: `电子发票（普通发票）
发票号码：26112000000182939999
开票日期：2026年11月30日
名称：购买方A
名称：北京/测试:餐饮*有限公司
（小写）¥128.50`,
    })
    const [checked] = detectDuplicates([rec])
    expect(buildRenamedFilename(checked, 'date-amount-seller')).toBe(
      '2026-11-30-128.50元-北京_测试_餐饮_有限公司.pdf',
    )
  })
})

describe('ECDSA P-256 离线激活码验签', () => {
  it('能验证真实生成的激活码并拒绝篡改过的激活码', async () => {
    const licenseFile = resolve(
      process.cwd(),
      'scripts/generated-licenses-personal-2026-11-30.txt',
    )
    const firstCode = readFileSync(licenseFile, 'utf8').trim().split('\n')[0]
    expect(firstCode).toBeTruthy()

    const verified = await verifyLicenseCode(firstCode)
    expect(verified).not.toBeNull()
    expect(verified?.tier).toBe('personal')

    // 篡改签名中间有效字节必须验签失败
    const idx = firstCode.length - 5
    const flipped = firstCode[idx] === 'A' ? 'B' : 'A'
    const tampered = `${firstCode.slice(0, idx)}${flipped}${firstCode.slice(idx + 1)}`
    const tamperedResult = await verifyLicenseCode(tampered)
    expect(tamperedResult).toBeNull()
  })
})
