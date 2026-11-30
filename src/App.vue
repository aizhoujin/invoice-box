<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Crown,
  FileSpreadsheet,
  FileText,
  Lock,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-vue-next'
import PricingModal from './components/PricingModal.vue'
import { exportInvoicesToExcel } from './core/excelExporter'
import { computeInvoiceStats, detectDuplicates, parseInvoiceText } from './core/invoiceParser'
import { FREE_BATCH_LIMIT, loadSavedLicense } from './core/license'
import { extractPdfText } from './core/pdfReader'
import { createSampleInvoices } from './core/sampleInvoices'
import { buildRenamedFilename, exportRenamedZip } from './core/zipExporter'
import type { InvoiceRecord, LicenseState, RenameTemplate } from './types/invoice'

const records = ref<InvoiceRecord[]>([])
const isDragging = ref(false)
const isProcessing = ref(false)
const processProgress = ref({ done: 0, total: 0 })
const excludeDuplicates = ref(true)
const renameTemplate = ref<RenameTemplate>('date-amount-seller')
const pricingOpen = ref(false)
const toastMessage = ref('')
const limitReachedCount = ref(0)

const license = ref<LicenseState>({
  tier: 'free',
  code: '',
  licenseId: '',
  issuedAt: '',
})

const isPaid = computed(() => license.value.tier !== 'free')
const stats = computed(() => computeInvoiceStats(records.value))
const hasPhysicalFiles = computed(() => records.value.some((r) => r.file !== null))

const fileInputRef = ref<HTMLInputElement | null>(null)

function showToast(msg: string): void {
  toastMessage.value = msg
  window.setTimeout(() => {
    if (toastMessage.value === msg) {
      toastMessage.value = ''
    }
  }, 4000)
}

onMounted(async () => {
  license.value = await loadSavedLicense()
})

async function handleFiles(fileList: FileList | File[]): Promise<void> {
  const pdfFiles = [...fileList].filter(
    (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
  )
  if (pdfFiles.length === 0) {
    showToast('请选择电子发票 PDF 文件')
    return
  }

  let filesToProcess = pdfFiles
  limitReachedCount.value = 0

  if (!isPaid.value) {
    const remaining = Math.max(0, FREE_BATCH_LIMIT - records.value.length)
    if (remaining === 0) {
      limitReachedCount.value = pdfFiles.length
      pricingOpen.value = true
      return
    }
    if (pdfFiles.length > remaining) {
      limitReachedCount.value = pdfFiles.length - remaining
      filesToProcess = pdfFiles.slice(0, remaining)
    }
  }

  isProcessing.value = true
  processProgress.value = { done: 0, total: filesToProcess.length }

  const newlyParsed: InvoiceRecord[] = []

  for (const file of filesToProcess) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    try {
      const rawText = await extractPdfText(file)
      const parsed = parseInvoiceText({
        id,
        fileName: file.name,
        fileSize: file.size,
        file,
        rawText,
      })
      newlyParsed.push(parsed)
    } catch {
      newlyParsed.push({
        id,
        fileName: file.name,
        fileSize: file.size,
        file,
        invoiceType: '解析失败',
        invoiceNumber: '',
        invoiceCode: '',
        issueDate: '',
        buyerName: '',
        buyerTaxId: '',
        sellerName: '',
        sellerTaxId: '',
        itemSummary: '',
        amountExcludingTax: 0,
        taxAmount: 0,
        totalAmount: 0,
        checkCode: '',
        remarks: '',
        status: 'error',
        duplicateOfId: null,
        warnings: ['PDF 文件损坏或已加密，无法直接读取'],
        rawText: '',
      })
    }
    processProgress.value.done += 1
  }

  records.value = detectDuplicates([...records.value, ...newlyParsed])
  isProcessing.value = false

  if (limitReachedCount.value > 0) {
    showToast(
      `免费版已解析前 ${filesToProcess.length} 张，剩余 ${limitReachedCount.value} 张需解锁永久版`,
    )
    pricingOpen.value = true
  } else {
    showToast(`解析完成：共导入 ${newlyParsed.length} 张发票`)
  }
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement
  if (input.files && input.files.length > 0) {
    void handleFiles(input.files)
    input.value = ''
  }
}

function onDrop(event: DragEvent): void {
  isDragging.value = false
  if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
    void handleFiles(event.dataTransfer.files)
  }
}

function loadSamples(): void {
  records.value = createSampleInvoices()
  showToast('已加载 4 张模拟电子发票（含 1 张重复报销发票）')
}

function removeRecord(id: string): void {
  records.value = detectDuplicates(records.value.filter((r) => r.id !== id))
}

function clearAll(): void {
  records.value = []
  limitReachedCount.value = 0
}

function handleExportExcel(): void {
  if (records.value.length === 0) {
    showToast('请先导入发票后再导出')
    return
  }
  exportInvoicesToExcel(records.value, excludeDuplicates.value)
  showToast('报销汇总 Excel 已生成并开始下载')
}

async function handleExportZip(): Promise<void> {
  if (records.value.length === 0) {
    showToast('请先导入发票')
    return
  }
  if (!isPaid.value) {
    pricingOpen.value = true
    return
  }
  if (!hasPhysicalFiles.value) {
    showToast('当前为示例数据，请导入真实 PDF 文件以体验批量重命名打包')
    return
  }
  const packed = await exportRenamedZip(
    records.value,
    renameTemplate.value,
    excludeDuplicates.value,
  )
  showToast(`已按规则重命名并打包 ${packed} 个 PDF 文件`)
}

function onLicenseActivated(newState: LicenseState): void {
  license.value = newState
  limitReachedCount.value = 0
  showToast('激活成功！已解除全部数量与功能限制')
}

function formatMoney(val: number): string {
  return val.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
</script>

<template>
  <div class="min-h-screen bg-slate-50 text-slate-900">
    <!-- 顶部导航 -->
    <header class="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div class="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <div class="flex items-center gap-2.5">
          <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
            <FileSpreadsheet class="h-5 w-5" />
          </div>
          <div>
            <div class="flex items-center gap-2">
              <span class="text-base font-bold tracking-tight text-slate-900">票据盒 InvoiceBox</span>
              <span class="hidden rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 sm:inline-flex">
                100% 本地离线 · 零上传
              </span>
            </div>
            <p class="text-[11px] text-slate-500">数电 / 增值税电子发票批量汇总 · 查重 · 重命名</p>
          </div>
        </div>

        <div class="flex items-center gap-2.5">
          <button
            v-if="isPaid"
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700"
            @click="pricingOpen = true"
          >
            <Crown class="h-3.5 w-3.5" />
            {{ license.tier === 'pro' ? '专业版已激活' : '个人永久版已激活' }}
          </button>
          <button
            v-else
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
            @click="pricingOpen = true"
          >
            <Crown class="h-3.5 w-3.5 text-amber-400" />
            解锁永久版（¥39.9）
          </button>
        </div>
      </div>
    </header>

    <!-- 轻提示 -->
    <div
      v-if="toastMessage"
      class="fixed bottom-5 right-5 z-40 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white shadow-lg"
    >
      {{ toastMessage }}
    </div>

    <main class="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <!-- 标题区 -->
      <section class="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 class="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            50 张电子发票，3 秒自动汇总成报销 Excel
          </h1>
          <p class="mt-1.5 text-sm text-slate-600">
            全程在你的浏览器本地解析，<strong class="text-slate-800">不上传任何文件到服务器</strong>。支持自动查重防重复报销、按“日期-金额-商家”批量重命名。
          </p>
        </div>
        <button
          type="button"
          class="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 sm:self-auto"
          @click="loadSamples"
        >
          <Sparkles class="h-3.5 w-3.5" />
          没有现成发票？加载 4 张示例体验
        </button>
      </section>

      <!-- 上传拖拽区 -->
      <section
        class="relative mb-6 rounded-2xl border-2 border-dashed p-8 text-center transition"
        :class="
          isDragging
            ? 'border-blue-500 bg-blue-50/70'
            : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-slate-50/50'
        "
        @dragover.prevent="isDragging = true"
        @dragleave.prevent="isDragging = false"
        @drop.prevent="onDrop"
      >
        <input
          ref="fileInputRef"
          type="file"
          accept=".pdf,application/pdf"
          multiple
          class="hidden"
          @change="onFileChange"
        />

        <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
          <UploadCloud class="h-6 w-6" />
        </div>
        <p class="mt-3 text-base font-semibold text-slate-900">
          将电子发票 PDF 拖放到此处，或
          <button
            type="button"
            class="text-blue-600 underline decoration-blue-300 underline-offset-4 hover:text-blue-700"
            @click="fileInputRef?.click()"
          >
            点击批量选择文件
          </button>
        </p>
        <p class="mt-1.5 text-xs text-slate-500">
          支持数电普票/专票、增值税电子普通/专用发票、铁路电子客票
          <span v-if="!isPaid" class="ml-1 font-medium text-amber-600">
            · 免费版单次可体验 {{ FREE_BATCH_LIMIT }} 张
          </span>
          <span v-else class="ml-1 font-medium text-emerald-600">
            · 已解锁无限制批量导入
          </span>
        </p>

        <div
          v-if="isProcessing"
          class="mt-4 inline-flex items-center gap-2 rounded-full bg-blue-600 px-4 py-1.5 text-xs font-medium text-white"
        >
          正在本地解析：{{ processProgress.done }} / {{ processProgress.total }} 张...
        </div>
      </section>

      <!-- 汇总统计卡片 -->
      <section v-if="records.length > 0" class="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p class="text-xs font-medium text-slate-500">有效票据 / 总导入</p>
          <p class="mt-1.5 text-2xl font-bold text-slate-900">
            {{ stats.validCount }}
            <span class="text-sm font-normal text-slate-400">/ {{ stats.totalCount }} 张</span>
          </p>
        </div>

        <div class="rounded-xl border border-blue-200 bg-blue-50/40 p-4 shadow-2xs">
          <p class="text-xs font-medium text-blue-700">有效价税合计（可报销）</p>
          <p class="mt-1.5 text-2xl font-extrabold text-blue-700">
            ¥{{ formatMoney(stats.validTotalAmount) }}
          </p>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <p class="text-xs font-medium text-slate-500">不含税金额 / 税额</p>
          <p class="mt-1.5 text-lg font-bold text-slate-900">
            ¥{{ formatMoney(stats.validAmountExcludingTax) }}
          </p>
          <p class="text-xs text-slate-500">税额 ¥{{ formatMoney(stats.validTaxAmount) }}</p>
        </div>

        <div
          class="rounded-xl border p-4 shadow-2xs"
          :class="
            stats.duplicateCount > 0
              ? 'border-rose-200 bg-rose-50/60'
              : 'border-emerald-200 bg-emerald-50/40'
          "
        >
          <p
            class="text-xs font-medium"
            :class="stats.duplicateCount > 0 ? 'text-rose-700' : 'text-emerald-700'"
          >
            重复报销查重
          </p>
          <p
            class="mt-1.5 text-2xl font-bold"
            :class="stats.duplicateCount > 0 ? 'text-rose-700' : 'text-emerald-700'"
          >
            {{ stats.duplicateCount > 0 ? `拦截 ${stats.duplicateCount} 张` : '无重复' }}
          </p>
        </div>
      </section>

      <!-- 批量导出操作栏 -->
      <section
        v-if="records.length > 0"
        class="mb-4 flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs lg:flex-row lg:items-center"
      >
        <div class="flex flex-wrap items-center gap-3">
          <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              v-model="excludeDuplicates"
              type="checkbox"
              class="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            导出时自动剔除重复发票
          </label>

          <div class="flex items-center gap-2 text-xs text-slate-600">
            <span>重命名规则：</span>
            <select
              v-model="renameTemplate"
              class="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
            >
              <option value="date-amount-seller">日期-金额-销售方.pdf</option>
              <option value="date-seller-amount">日期-销售方-金额.pdf</option>
              <option value="seller-date-amount">销售方-日期-金额.pdf</option>
              <option value="number-amount-seller">发票号-金额-销售方.pdf</option>
            </select>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
            @click="handleExportExcel"
          >
            <FileSpreadsheet class="h-4 w-4" />
            导出报销 Excel
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-50"
            @click="handleExportZip"
          >
            <Lock v-if="!isPaid" class="h-3.5 w-3.5 text-amber-500" />
            <Archive v-else class="h-4 w-4 text-blue-600" />
            批量重命名打包 ZIP
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
            @click="clearAll"
          >
            <Trash2 class="h-3.5 w-3.5" />
            清空
          </button>
        </div>
      </section>

      <!-- 明细数据表格 -->
      <section
        v-if="records.length > 0"
        class="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
      >
        <div class="overflow-x-auto">
          <table class="w-full min-w-[920px] border-collapse text-left text-xs">
            <thead class="border-b border-slate-200 bg-slate-50 text-slate-600">
              <tr>
                <th class="px-3 py-3 font-semibold">状态</th>
                <th class="px-3 py-3 font-semibold">开票日期</th>
                <th class="px-3 py-3 font-semibold">发票号码</th>
                <th class="px-3 py-3 font-semibold">销售方名称</th>
                <th class="px-3 py-3 font-semibold">项目摘要</th>
                <th class="px-3 py-3 text-right font-semibold">不含税</th>
                <th class="px-3 py-3 text-right font-semibold">税额</th>
                <th class="px-3 py-3 text-right font-semibold">价税合计</th>
                <th class="px-3 py-3 font-semibold">重命名预览</th>
                <th class="px-3 py-3 text-center font-semibold">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              <tr
                v-for="row in records"
                :key="row.id"
                class="transition hover:bg-slate-50/70"
                :class="row.status === 'duplicate' ? 'bg-rose-50/40 text-slate-400' : ''"
              >
                <td class="px-3 py-3 whitespace-nowrap">
                  <span
                    v-if="row.status === 'parsed'"
                    class="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700"
                  >
                    <CheckCircle2 class="h-3 w-3" />
                    正常
                  </span>
                  <span
                    v-else-if="row.status === 'duplicate'"
                    class="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 font-medium text-rose-700"
                  >
                    <AlertTriangle class="h-3 w-3" />
                    重复
                  </span>
                  <span
                    v-else
                    class="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-medium text-amber-800"
                    :title="row.warnings.join('；')"
                  >
                    <AlertTriangle class="h-3 w-3" />
                    需核对
                  </span>
                </td>
                <td class="px-3 py-3 whitespace-nowrap font-mono">{{ row.issueDate || '-' }}</td>
                <td class="px-3 py-3 whitespace-nowrap font-mono text-slate-700">
                  {{ row.invoiceNumber || '-' }}
                </td>
                <td class="max-w-[200px] truncate px-3 py-3" :title="row.sellerName">
                  {{ row.sellerName || '-' }}
                </td>
                <td class="max-w-[180px] truncate px-3 py-3 text-slate-600" :title="row.itemSummary">
                  {{ row.itemSummary || '-' }}
                </td>
                <td class="px-3 py-3 text-right font-mono">
                  {{ formatMoney(row.amountExcludingTax) }}
                </td>
                <td class="px-3 py-3 text-right font-mono">{{ formatMoney(row.taxAmount) }}</td>
                <td
                  class="px-3 py-3 text-right font-mono font-bold"
                  :class="row.status === 'duplicate' ? 'line-through text-rose-400' : 'text-slate-900'"
                >
                  ¥{{ formatMoney(row.totalAmount) }}
                </td>
                <td
                  class="max-w-[200px] truncate px-3 py-3 text-slate-500"
                  :title="buildRenamedFilename(row, renameTemplate)"
                >
                  {{ buildRenamedFilename(row, renameTemplate) }}
                </td>
                <td class="px-3 py-3 text-center">
                  <button
                    type="button"
                    class="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    title="移除"
                    @click="removeRecord(row.id)"
                  >
                    <Trash2 class="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- 核心卖点与隐私保障 -->
      <section class="mt-10 grid gap-4 md:grid-cols-3">
        <div class="rounded-xl border border-slate-200 bg-white p-5">
          <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
            <ShieldCheck class="h-5 w-5" />
          </div>
          <h3 class="mt-3 text-sm font-bold text-slate-900">100% 本地解析，不泄密</h3>
          <p class="mt-1.5 text-xs leading-relaxed text-slate-600">
            所有 PDF 文本提取与 Excel 生成全部在你的浏览器内存里完成，断网也能运行，公司抬头、税号与金额绝不上传任何第三方服务器。
          </p>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-5">
          <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
            <FileText class="h-5 w-5" />
          </div>
          <h3 class="mt-3 text-sm font-bold text-slate-900">数电发票深度适配</h3>
          <p class="mt-1.5 text-xs leading-relaxed text-slate-600">
            针对 20 位全电/数电发票、传统增值税电子发票、滴滴/酒店/餐饮发票专门优化，精准提取税额、价税合计与税收分类项目名。
          </p>
        </div>

        <div class="rounded-xl border border-slate-200 bg-white p-5">
          <div class="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <AlertTriangle class="h-5 w-5" />
          </div>
          <h3 class="mt-3 text-sm font-bold text-slate-900">自动查重 + 一键归档</h3>
          <p class="mt-1.5 text-xs leading-relaxed text-slate-600">
            按发票号码自动识别重复下载或重复提交的票据，汇总时自动排除；一键按“日期-金额-销售方”重命名打包，财务审核一眼看清。
          </p>
        </div>
      </section>
    </main>

    <footer class="mt-12 border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-400">
      票据盒 InvoiceBox · 纯本地离线电子发票报销汇总工具 · 数据始终留在您的设备
    </footer>

    <PricingModal
      :open="pricingOpen"
      :license="license"
      @close="pricingOpen = false"
      @activated="onLicenseActivated"
    />
  </div>
</template>
