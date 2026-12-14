import { useState } from "react";
import {
  CheckCircle2,
  Save
} from "lucide-react";
import { toast } from "sonner";
import { joinMpesaRoom, newSocketKey } from "./../lib/mpesaRoom";

const otpInputClass =
  'mt-2 h-10 w-full rounded-md border border-white/10 bg-[#111317] px-3 text-sm text-white outline-none transition focus:border-teal-300/50 focus:ring-2 focus:ring-teal-300/10'

const verifyBtnClass =
  'inline-flex h-9 items-center justify-center gap-2 rounded-md bg-clay-500 px-3 text-xs font-bold text-white transition hover:bg-clay-400 disabled:opacity-50'

const verifyGhostBtnClass =
  'inline-flex h-9 items-center justify-center gap-2 rounded-md border border-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/[0.06] disabled:opacity-50'

async function verifyPost(url: string | undefined, body: any) {
  const res = await fetch(String(url), {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': import.meta.env.VITE_API_KEY,
    },
    body: JSON.stringify(body),
  })
  return res.json()
}

const verifyEndpoint = (dev?: string, live?: string) =>
  import.meta.env.VITE_ENVIRONMENT === 'development' ? dev : live

export function TelephoneMpesaVerify({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<'mpesa' | 'airtel'>('mpesa')
  const [airtelPhone, setAirtelPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [merchant, setMerchant] = useState<string>('')
  const modeLabel = mode === 'airtel' ? 'Airtel Money' : 'M-PESA (Safaricom)'

  const send = async () => {
    setBusy(true)
    try {
      const socketKey = newSocketKey()
      const payload: Record<string, unknown> = { socket_key: socketKey, mode }
      if (mode === 'airtel' && airtelPhone.trim()) payload.telephone = airtelPhone.trim()
      const { status, message, error, merchant, sig, sockets_url } = await verifyPost(
        verifyEndpoint(
          import.meta.env.VITE_VERIFY_TELEPHONE_STUDIO,
          import.meta.env.VITE_VERIFY_TELEPHONE_STUDIO_LIVE,
        ),
        payload,
      )
      if (!status) {
        toast.error(error || message || `could not send ${modeLabel}`)
        return
      }
      setMerchant(merchant)
      toast.success(message || `${modeLabel} prompt sent`)

      // Signed room - the confirm endpoint re-checks with the provider, this
      // only drives the toast UX so the user sees the payment land.
      try {
        const leave = joinMpesaRoom(sockets_url || import.meta.env.VITE_SOCKET_URL, merchant, socketKey, sig, async (data: any) => {
          if (data.ResultCode !== 0 && data.ResultCode !== undefined) {
            toast.error('transaction canceled')
            leave()
            return null
          }
          leave()
          toast.success('payment received - confirming…')
          await confirm()
          return null
        })
      } catch (e) {
        console.log(e, 'socket')
      }
    } catch (e) {
      console.log(e, 'error')
      toast.error(`could not send ${modeLabel}`)
    } finally {
      setBusy(false)
    }
  }

  const confirm = async () => {
    setConfirming(true)
    try {
      const { status, message, error } = await verifyPost(
        verifyEndpoint(
          import.meta.env.VITE_VERIFY_TELEPHONE_CONFIRM_STUDIO,
          import.meta.env.VITE_VERIFY_TELEPHONE_CONFIRM_STUDIO_LIVE,
        ),
        { code: merchant },
      )
      if (status) {
        toast.success(message || 'telephone verified')
        onDone()
      } else {
        toast.error(error || message || 'could not confirm')
      }
    } catch (e) {
      console.log(e, 'error')
      toast.error('could not confirm')
    } finally {
      setConfirming(false)
    }
  }

  return (
    <div className="mt-4 space-y-3">
      <div className="flex gap-2">
        {(['mpesa', 'airtel'] as const).map((m) => (
          <button
            key={m}
            type="button"
            disabled={busy}
            onClick={() => setMode(m)}
            className={`rounded-md border px-3 py-1.5 text-xs font-semibold transition ${
              mode === m
                ? 'border-teal-300/60 bg-teal-300/15 text-teal-100'
                : 'border-white/10 bg-transparent text-sand-100/60 hover:bg-white/[0.04]'
            }`}
          >
            {m === 'airtel' ? 'Airtel Money' : 'M-PESA (Safaricom)'}
          </button>
        ))}
      </div>
      {mode === 'airtel' && (
        <input
          type="tel"
          value={airtelPhone}
          onChange={(e) => setAirtelPhone(e.target.value)}
          placeholder="Airtel phone (optional, e.g. 2547xxxxxxxx)"
          className={otpInputClass}
        />
      )}
      <p className="text-xs text-sand-100/50">
        Verify with either M-PESA (Safaricom) or Airtel Money (one provider suffices). We will send a KES 50 {modeLabel} prompt to this number. Enter the PIN, then confirm.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={verifyBtnClass} disabled={busy} onClick={send}>
          <Save className="size-4" />
          {busy ? 'sending…' : `Send ${modeLabel} prompt`}
        </button>
        {merchant && (
          <button
            type="button"
            className={verifyGhostBtnClass}
            disabled={confirming}
            onClick={confirm}
          >
            <CheckCircle2 className="size-4" />
            {confirming ? 'confirming…' : 'Confirm payment'}
          </button>
        )}
      </div>
    </div>
  )
}
