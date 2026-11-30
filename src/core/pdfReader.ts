import * as pdfjsLib from 'pdfjs-dist'
import workerRaw from 'pdfjs-dist/build/pdf.worker.min.mjs?raw'
import type { TextItem } from 'pdfjs-dist/types/src/display/api'

let workerInitialized = false

function ensurePdfWorker(): void {
  if (workerInitialized) return
  const blob = new Blob([workerRaw], { type: 'text/javascript' })
  pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob)
  workerInitialized = true
}

interface PositionedText {
  x: number
  y: number
  str: string
}

function isTextItem(item: unknown): item is TextItem {
  return (
    typeof item === 'object' &&
    item !== null &&
    'str' in item &&
    'transform' in item &&
    Array.isArray((item as TextItem).transform)
  )
}

/**
 * 纯浏览器本地提取 PDF 文本层，按视觉行序（Y 降序、X 升序）重组文本，
 * 确保数电发票和传统增值税电子发票的字段顺序稳定可解析。
 */
export async function extractPdfText(file: File): Promise<string> {
  ensurePdfWorker()
  const buffer = await file.arrayBuffer()
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
  })

  const pdf = await loadingTask.promise
  const pagesText: string[] = []

  for (let pageIndex = 1; pageIndex <= pdf.numPages; pageIndex += 1) {
    const page = await pdf.getPage(pageIndex)
    const content = await page.getTextContent()

    const items: PositionedText[] = []
    for (const rawItem of content.items) {
      if (!isTextItem(rawItem)) continue
      const text = rawItem.str.trim()
      if (!text) continue
      const x = rawItem.transform[4] ?? 0
      const y = rawItem.transform[5] ?? 0
      items.push({ x, y, str: text })
    }

    // Y 从上到下（数值由大到小），同一行（容差 4pt）按 X 从左到右
    items.sort((a, b) => {
      if (Math.abs(a.y - b.y) > 4) {
        return b.y - a.y
      }
      return a.x - b.x
    })

    const lines: string[] = []
    let currentLineY: number | null = null
    let currentLineTokens: string[] = []

    for (const item of items) {
      if (currentLineY === null || Math.abs(item.y - currentLineY) <= 4) {
        currentLineY = currentLineY ?? item.y
        currentLineTokens.push(item.str)
      } else {
        lines.push(currentLineTokens.join(' '))
        currentLineY = item.y
        currentLineTokens = [item.str]
      }
    }
    if (currentLineTokens.length > 0) {
      lines.push(currentLineTokens.join(' '))
    }

    pagesText.push(lines.join('\n'))
  }

  return pagesText.join('\n\n')
}
