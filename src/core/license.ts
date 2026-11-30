import type { LicensePayload, LicenseState } from '../types/invoice'
import { LICENSE_PUBLIC_JWK } from './publicKey'

const STORAGE_KEY = 'invoicebox_license_v1'
export const FREE_BATCH_LIMIT = 5

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const normalized = base64Url.replace(/-/g, '+').replace(/_/g, '/')
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=')
  const binary = atob(padded)
  const buffer = new ArrayBuffer(binary.length)
  const bytes = new Uint8Array(buffer)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function decodePayload(payloadB64: string): LicensePayload | null {
  try {
    const bytes = base64UrlToUint8Array(payloadB64)
    const json = new TextDecoder().decode(bytes)
    const parsed: unknown = JSON.parse(json)
    if (typeof parsed !== 'object' || parsed === null) return null
    const obj = parsed as Record<string, unknown>
    if (
      obj.v === 1 &&
      (obj.tier === 'personal' || obj.tier === 'pro') &&
      typeof obj.id === 'string' &&
      typeof obj.iat === 'string'
    ) {
      return {
        v: 1,
        tier: obj.tier,
        id: obj.id,
        iat: obj.iat,
      }
    }
    return null
  } catch {
    return null
  }
}

export async function verifyLicenseCode(rawCode: string): Promise<LicenseState | null> {
  const code = rawCode.trim()
  const parts = code.split('.')
  if (parts.length !== 3 || parts[0] !== 'IBOX') {
    return null
  }

  const payloadB64 = parts[1]
  const sigB64 = parts[2]
  if (!payloadB64 || !sigB64) {
    return null
  }

  const payload = decodePayload(payloadB64)
  if (!payload) {
    return null
  }

  try {
    const publicKey = await crypto.subtle.importKey(
      'jwk',
      LICENSE_PUBLIC_JWK,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    )

    const signatureBytes = base64UrlToUint8Array(sigB64)
    const dataBytes = new TextEncoder().encode(payloadB64)

    const valid = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      signatureBytes,
      dataBytes,
    )

    if (!valid) return null

    return {
      tier: payload.tier,
      code,
      licenseId: payload.id,
      issuedAt: payload.iat,
    }
  } catch {
    return null
  }
}

export async function loadSavedLicense(): Promise<LicenseState> {
  const fallback: LicenseState = {
    tier: 'free',
    code: '',
    licenseId: '',
    issuedAt: '',
  }
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return fallback
    const verified = await verifyLicenseCode(saved)
    if (!verified) {
      localStorage.removeItem(STORAGE_KEY)
      return fallback
    }
    return verified
  } catch {
    return fallback
  }
}

export async function activateLicense(rawCode: string): Promise<LicenseState | null> {
  const verified = await verifyLicenseCode(rawCode)
  if (!verified) return null
  try {
    localStorage.setItem(STORAGE_KEY, verified.code)
  } catch {
    // 隐私模式可能禁用 localStorage，内存态仍可用
  }
  return verified
}

export function clearLicense(): void {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore
  }
}
