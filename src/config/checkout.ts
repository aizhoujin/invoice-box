export interface PricingPlan {
  id: 'personal' | 'pro'
  name: string
  price: string
  originalPrice: string
  badge: string
  description: string
  features: string[]
  checkoutUrl: string
}

/**
 * 购买链接配置：
 * 在面包多（mbd.pub）或爱发电创建商品后，将下方 checkoutUrl 替换为你的商品链接即可。
 */
export const PRICING_PLANS: PricingPlan[] = [
  {
    id: 'personal',
    name: '个人永久买断版',
    price: '¥1.9',
    originalPrice: '¥29.9',
    badge: '早鸟试水价',
    description: '一次付费，永久本地使用，适合出差党、销售与自由职业者',
    features: [
      '解除单次 5 张限制，单次支持导入 500+ 张 PDF',
      '一键导出标准报销 Excel（含明细表 + 按月汇总表）',
      '自动查重拦截，防止重复报销',
      '4 种规则批量重命名 PDF 并打包 ZIP 下载',
      '100% 本地离线运行，后续规则更新免费',
    ],
    checkoutUrl: 'https://mbd.pub/o/bread/YZaWmptpaA==',
  },
  {
    id: 'pro',
    name: '财务 / 团队专业版',
    price: '¥19.9',
    originalPrice: '¥99',
    badge: '财务高频首选',
    description: '适合专职财务、行政与小微企业多设备长期使用',
    features: [
      '包含个人版全部功能，无张数与次数限制',
      '支持在公司/家用多台电脑离线激活使用',
      '提供离线单机安装包（无网内网财务电脑可用）',
      '支持 1 次免费定制 Excel 导出列模板',
      '优先响应特殊票面解析适配',
    ],
    checkoutUrl: 'https://mbd.pub/o/bread/YZaWmptpag==',
  },
]
