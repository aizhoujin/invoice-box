# 票据盒 InvoiceBox

纯浏览器本地运行的电子发票批量解析、查重与归档工具，基于 Vue 3 + TypeScript + `pdfjs-dist` + `xlsx` + `jszip` 构建。

- **在线体验（零上传，断网可用）**：https://aizhoujin.github.io/invoice-box/

## 核心功能

- **纯本地 PDF 文本层解析**：使用 `pdfjs-dist` 按视觉坐标重组文本行，适配数电普票/专票与传统增值税电子发票，所有文件仅在浏览器内存处理，不上传服务器。
- **自动拦截重复报销**：按发票号码与组合指纹自动判重，汇总与导出时自动剔除重复票据。
- **双表报销 Excel 导出**：一键生成「发票明细汇总」与「按月汇总统计」两个工作表。
- **批量重命名打包**：支持按 `日期-金额-销售方` 等 4 种财务命名规则清洗非法字符并打包 ZIP 下载。

## 本地运行

```bash
pnpm install
pnpm dev
```

## 测试与构建

```bash
pnpm test
pnpm build
```
