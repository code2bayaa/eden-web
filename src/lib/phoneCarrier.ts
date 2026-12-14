/**
 * Detects whether a Kenyan mobile number (full or masked like "0733 *** 456")
 * belongs to Airtel Kenya or Safaricom (M-PESA).
 *
 * Airtel Kenya prefixes: 073x, 0750-0756, 0762, 078x, 010x
 * All other Kenyan mobile prefixes default to M-PESA.
 */
export type PayMode = 'mpesa' | 'airtel'

export function detectPayModeFromPhone(phone?: string | null): PayMode {
  const raw = String(phone || '').trim()
  if (!raw) return 'mpesa'

  // Extract leading digits (handles masked values like "0733 *** 456" as well as "254733123456" or "+254733...")
  const prefixDigits = raw.replace(/^\+/, '').match(/^\d+/)?.[0] || ''
  let normalizedPrefix = prefixDigits
  if (normalizedPrefix.startsWith('254')) {
    normalizedPrefix = normalizedPrefix.slice(3)
  } else if (normalizedPrefix.startsWith('0')) {
    normalizedPrefix = normalizedPrefix.slice(1)
  }

  // Airtel Kenya 3-digit subscriber prefixes (without leading 0 / 254)
  if (/^(73\d|75[0-6]|762|78\d|10\d)/.test(normalizedPrefix)) {
    return 'airtel'
  }
  return 'mpesa'
}

export function payModeLabel(mode?: string | null): string {
  return String(mode || '').toLowerCase() === 'airtel' ? 'Airtel Money' : 'M-PESA'
}
