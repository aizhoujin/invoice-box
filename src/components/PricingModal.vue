<script setup lang="ts">
import { ref } from 'vue'
import { Check, KeyRound, ShieldCheck, Sparkles, X } from 'lucide-vue-next'
import { PRICING_PLANS } from '../config/checkout'
import { activateLicense } from '../core/license'
import type { LicenseState } from '../types/invoice'

const props = defineProps<{
  open: boolean
  license: LicenseState
}>()

const emit = defineEmits<{
  close: []
  activated: [state: LicenseState]
}>()

const inputCode = ref('')
const errorMessage = ref('')
const successMessage = ref('')
const verifying = ref(false)

async function handleActivate(): Promise<void> {
  errorMessage.value = ''
  successMessage.value = ''
  const trimmed = inputCode.value.trim()
  if (!trimmed) {
    errorMessage.value = '请先粘贴您的激活码'
    return
  }

  verifying.value = true
  try {
    const result = await activateLicense(trimmed)
    if (!result) {
      errorMessage.value = '激活码无效或格式错误，请核对是否复制完整（以 IBOX. 开头）'
      return
    }
    successMessage.value = `激活成功！已解锁 ${result.tier === 'pro' ? '财务/团队专业版' : '个人永久买断版'}`
    inputCode.value = ''
    emit('activated', result)
  } finally {
    verifying.value = false
  }
}

function handleCheckout(url: string): void {
  if (url.includes('REPLACE_')) {
    errorMessage.value = '提示：购买链接尚未配置，请在 src/config/checkout.ts 填入你的面包多/爱发电商品链接。'
    return
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}
</script>

<template>
  <div
    v-if="props.open"
    class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
    @click.self="emit('close')"
  >
    <div class="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
      <button
        type="button"
        class="absolute top-4 right-4 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        aria-label="关闭"
        @click="emit('close')"
      >
        <X class="h-5 w-5" />
      </button>

      <div class="mb-6">
        <div class="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
          <Sparkles class="h-3.5 w-3.5" />
          一次买断 · 永久本地离线使用 · 无订阅续费
        </div>
        <h2 class="mt-3 text-2xl font-bold text-slate-900">解锁票据盒无限制版</h2>
        <p class="mt-1 text-sm text-slate-500">
          免费版单次可体验 5 张发票；购买激活码后自动发卡，粘贴即可 1 秒离线解锁。
        </p>
      </div>

      <!-- 已有激活码输入区 -->
      <div class="mb-6 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div class="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <KeyRound class="h-4 w-4 text-blue-600" />
          <span>已有激活码？在此粘贴解锁</span>
          <span
            v-if="props.license.tier !== 'free'"
            class="ml-auto rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700"
          >
            当前已激活：{{ props.license.tier === 'pro' ? '专业版' : '个人永久版' }}
          </span>
        </div>
        <div class="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            v-model="inputCode"
            type="text"
            placeholder="粘贴以 IBOX. 开头的激活码..."
            class="flex-1 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            @keyup.enter="handleActivate"
          />
          <button
            type="button"
            :disabled="verifying"
            class="rounded-lg bg-slate-900 px-5 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50"
            @click="handleActivate"
          >
            {{ verifying ? '验证中...' : '立即激活' }}
          </button>
        </div>
        <p v-if="errorMessage" class="mt-2 text-xs text-rose-600">{{ errorMessage }}</p>
        <p v-if="successMessage" class="mt-2 text-xs font-medium text-emerald-600">{{ successMessage }}</p>
      </div>

      <!-- 方案卡片 -->
      <div class="grid gap-4 md:grid-cols-2">
        <div
          v-for="plan in PRICING_PLANS"
          :key="plan.id"
          class="flex flex-col rounded-xl border p-5 transition"
          :class="
            plan.id === 'personal'
              ? 'border-blue-500 bg-blue-50/30 ring-1 ring-blue-500/20'
              : 'border-slate-200 bg-white'
          "
        >
          <div class="flex items-center justify-between">
            <span class="text-base font-bold text-slate-900">{{ plan.name }}</span>
            <span
              class="rounded-full px-2.5 py-0.5 text-xs font-medium"
              :class="
                plan.id === 'personal'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700'
              "
            >
              {{ plan.badge }}
            </span>
          </div>
          <div class="mt-3 flex items-baseline gap-2">
            <span class="text-3xl font-extrabold text-slate-900">{{ plan.price }}</span>
            <span class="text-sm text-slate-400 line-through">{{ plan.originalPrice }}</span>
            <span class="text-xs text-slate-500">/ 永久买断</span>
          </div>
          <p class="mt-2 text-xs text-slate-500">{{ plan.description }}</p>

          <ul class="mt-4 flex-1 space-y-2 text-sm text-slate-700">
            <li v-for="feat in plan.features" :key="feat" class="flex items-start gap-2">
              <Check class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{{ feat }}</span>
            </li>
          </ul>

          <button
            type="button"
            class="mt-5 w-full rounded-lg py-2.5 text-sm font-semibold transition"
            :class="
              plan.id === 'personal'
                ? 'bg-blue-600 text-white hover:bg-blue-700'
                : 'bg-slate-900 text-white hover:bg-slate-800'
            "
            @click="handleCheckout(plan.checkoutUrl)"
          >
            立即获取激活码（付款自动发卡）
          </button>
        </div>
      </div>

      <div class="mt-5 flex items-center justify-center gap-2 text-xs text-slate-400">
        <ShieldCheck class="h-4 w-4 text-emerald-600" />
        <span>非对称加密离线验签 · 激活码保存在您的浏览器本地，不收集任何个人或财务数据</span>
      </div>
    </div>
  </div>
</template>
