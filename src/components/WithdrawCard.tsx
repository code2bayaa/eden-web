import { useEffect, useRef, useState } from 'react'
import type { Dispatch, SetStateAction } from 'react'
import { io, type Socket } from 'socket.io-client'
import { toast } from 'sonner'
import { BadgeDollarSign, CheckCircle2, Circle, Wallet } from 'lucide-react'
import { detectPayModeFromPhone, type PayMode } from '../lib/phoneCarrier'

/**
 * Eden Studio / Business wallet withdrawal - M-PESA (Safaricom) or Airtel Money B2C
 * to the account's single verified mobile money provider.
 */
export type Withdrawal = {
  id: number
  ref: string
  mode?: 'mpesa' | 'airtel' | string
  amount: number
  status: 'pending' | 'completed' | 'failed' | string
  phone: string
  receipt: string
  error: string
  time: string
  conversation_id: string
  originator_conversation_id: string
}

export type Payout = {
  phone: string
  mode?: PayMode
  min: number
  withdrawals: Withdrawal[]
  monetized: boolean
  earnings?: Earnings
  schedule?: { constant_date: number; probation_days: number }
  verified: boolean
}

export type Earnings = Record<string, { views: number; credits: number; amount: number }>

const WITHDRAW_URL: string =
  import.meta.env.VITE_ENVIRONMENT === 'development' ? import.meta.env.VITE_WITHDRAW : import.meta.env.VITE_WITHDRAW_LIVE

const headers = { 'Content-Type': 'application/json', 'x-api-key': import.meta.env.VITE_API_KEY }

function newSocketKey(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

export function WithdrawCard({ total, wallet, verified, setTotal, payout, setPayout, withdrawUrl }: {
  total: number
  wallet: number
  verified: boolean
  setTotal: Dispatch<SetStateAction<number>>
  payout: Payout
  setPayout: Dispatch<SetStateAction<Payout>>
  withdrawUrl?: string
}) {
  const activeWithdrawUrl = withdrawUrl || WITHDRAW_URL
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const watch = useRef<{ socket?: Socket; timer?: number; stop?: number }>({})

  const activeMode: PayMode = payout.mode === 'airtel' || (!payout.mode && detectPayModeFromPhone(payout.phone) === 'airtel')
    ? 'airtel'
    : 'mpesa'
  const modeLabel = activeMode === 'airtel' ? 'Airtel Money' : 'M-PESA (Safaricom)'

  const pending = payout.withdrawals.find((w) => w.status === 'pending')

  const stopWatching = () => {
    const w = watch.current
    w.socket?.disconnect()
    if (w.timer) window.clearInterval(w.timer)
    if (w.stop) window.clearTimeout(w.stop)
    watch.current = {}
  }
  useEffect(() => stopWatching, [])

  const upsert = (w: Withdrawal) =>
    setPayout((p) => ({ ...p, withdrawals: [w, ...p.withdrawals.filter((x) => x.id !== w.id)].slice(0, 10) }))

  const check = async (id: number) => {
    try {
      const res = await fetch(`${activeWithdrawUrl}/${id}`, { method: 'GET', credentials: 'include', headers })
      const { status, data, balance } = await res.json()
      if (!status) return
      upsert(data)
      if (typeof balance === 'number') setTotal(balance)
      if (data.status === 'completed') {
        stopWatching()
        const via = data.mode === 'airtel' ? 'Airtel Money' : 'M-PESA (Safaricom)'
        toast.success(`KES ${data.amount} sent to ${data.phone}${data.receipt ? ` · ${via} ${data.receipt}` : ''}`)
      } else if (data.status === 'failed') {
        stopWatching()
        toast.error(data.error || 'The payout failed. The amount is back in your wallet.')
      }
    } catch {
      // offline or the API is down - the next tick tries again
    }
  }

  const follow = (w: Withdrawal, key: string, socketsUrl: string, sig?: string) => {
    stopWatching()
    const ids = [w.conversation_id, w.originator_conversation_id].filter(Boolean)
    if (key && socketsUrl && ids.length) {
      const socket = io(socketsUrl, { transports: ['websocket', 'polling'] })
      socket.on('connect', () =>
        ids.forEach((id) => socket.emit('user', sig ? { merchant: id, key, sig } : `${id}$${key}`))
      )
      const heard = (payload: { data?: { ConversationID?: string; OriginatorConversationID?: string } }) => {
        const r = payload?.data
        if (r && (ids.includes(r.ConversationID || '') || ids.includes(r.OriginatorConversationID || ''))) void check(w.id)
      }
      socket.on('results', heard)
      socket.on('timeout', heard)
      watch.current.socket = socket
    }
    watch.current.timer = window.setInterval(() => void check(w.id), 6000)
    watch.current.stop = window.setTimeout(stopWatching, 5 * 60 * 1000)
  }

  useEffect(() => {
    if (pending) void check(pending.id)
  }, [pending?.id])

  const submit = async () => {
    if (verified === false) {
      return toast.error("Verify contacts email and telephone first")
    }
    const value = Number(amount)
    if (!Number.isInteger(value) || value <= 0) return toast.error('Enter a whole number of shillings')
    if (value < payout.min) return toast.error(`The minimum withdrawal is KES ${payout.min}`)
    if (value > total) return toast.error(`Your wallet holds KES ${total.toFixed(2)}`)
    setBusy(true)
    try {
      const socket_key = newSocketKey()
      const res = await fetch(activeWithdrawUrl, {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ amount: value, socket_key, mode: activeMode }),
      })
      const { status, message, data } = await res.json()
      if (!status) return toast.error(message || 'Withdrawal failed')
      toast.success(message)
      upsert(data)
      setTotal((b) => b - value)
      setAmount('')
      setOpen(false)
      follow(data, socket_key, data.sockets_url, data.sig)
    } catch (error: any) {
      toast.error(error?.message || 'Network error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-lg border border-teal-300/20 bg-teal-300/10 p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-teal-100/70">Wallet account</p>
          <p className="mt-2 text-3xl font-semibold text-white">KES {total.toFixed(2)}</p>
        </div>
        <div>
          <p className='text-[10px] font-bold uppercase tracking-[0.18em] text-teal-100/70'>Monthly Earning</p>
          <p className="mt-2 text-3xl font-semibold text-white">KES {wallet.toFixed(2)}</p>
        </div>
        <Wallet className="size-8 text-teal-200" />
      </div>

      {open ? (
        <div className="mt-6 space-y-3">
          <div className="flex items-center justify-between rounded-md border border-teal-300/35 bg-teal-300/15 px-3 py-2 text-xs text-teal-100">
            <span className="font-semibold">Verified Payout Channel: {modeLabel}</span>
            <span className="text-teal-100/75">{payout.phone || 'account number'}</span>
          </div>
          <label className="block text-xs text-sand-100/70">
            Amount (KES) - paid by {modeLabel} to {payout.phone || 'your account number'}
            <input
              type="number" inputMode="numeric" min={payout.min} max={total.toFixed(2)} step={1} value={amount}
              onChange={(e) => setAmount(e.target.value)} placeholder={`Min ${payout.min}`}
              className="mt-1 h-10 w-full rounded-md border border-white/10 bg-[#111317] px-3 text-sm text-white outline-none focus:border-teal-300/60"
            />
          </label>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={submit}
              className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-md bg-white px-4 text-sm font-bold text-[#111317] hover:bg-sand-100 disabled:opacity-60">
              <BadgeDollarSign className="size-4" />
              {busy ? 'Sending…' : `Send to ${modeLabel}`}
            </button>
            <button type="button" disabled={busy} onClick={() => setOpen(false)}
              className="inline-flex h-10 items-center justify-center rounded-md border border-white/10 px-3 text-sm text-white hover:bg-white/[0.06]">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={!payout.verified || !!pending || Math.floor(total) < payout.min}
          onClick={() => setOpen(true)}
          title={!payout.monetized ? 'Withdrawals open once this account is monetized' : pending ? 'A withdrawal is still being processed' : total < payout.min ? `The minimum withdrawal is KES ${payout.min}` : ''}
          className="mt-6 inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-white px-4 text-sm font-bold text-[#111317] hover:bg-sand-100 disabled:opacity-60">
          <BadgeDollarSign className="size-4" />
          {pending ? 'Withdrawal processing…' : `Withdraw via ${modeLabel}`}
        </button>
      )}
      <>
        <p className="mt-3 text-xs text-teal-100/70">
          Withdraw amount in wallet anytime
        </p>
        <p className="mt-3 text-xs text-teal-100/70">
          Monthly earnings are added to wallet once monetization is active.
        </p>
        <p className="mt-3 text-xs text-teal-100/70">
          Withdraw amount once verified contacts ({modeLabel})
        </p>
      </>

      {payout.withdrawals.length > 0 && (
        <ul className="mt-5 space-y-2 border-t border-white/10 pt-4">
          {payout.withdrawals.slice(0, 5).map((w) => (
            <li key={w.id} className="flex items-start justify-between gap-3 text-xs">
              <span className="flex items-start gap-2 text-sand-100/70">
                {w.status === 'completed' ? <CheckCircle2 className="mt-0.5 size-3.5 text-teal-200" /> : <Circle className={`mt-0.5 size-3.5 ${w.status === 'failed' ? 'text-clay-400' : 'text-sand-100/40'}`} />}
                <span>
                  {w.ref} · {w.mode === 'airtel' ? 'Airtel Money' : 'M-PESA (Safaricom)'} · {w.status === 'completed' ? (w.receipt ? `Receipt ${w.receipt}` : 'sent') : w.status}
                  {w.status === 'failed' && w.error ? <span className="block text-sand-100/45">{w.error}</span> : null}
                </span>
              </span>
              <span className="shrink-0 font-semibold text-white">KES {w.amount}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
