import { useEffect, useState } from "react";
import {
  Plus,
  Save
} from "lucide-react";
import { toast, Toaster } from "sonner";
// import { joinMpesaRoom, newSocketKey } from "./../lib/mpesaRoom";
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

export function AddEmailFlow({ pending, onDone }: { pending: string | null; onDone: () => void }) {
  const [email, setEmail] = useState(pending || '')
  const [otp, setOtp] = useState('')
  const [stage, setStage] = useState<'idle' | 'sent'>(pending ? 'sent' : 'idle')
  const [busy, setBusy] = useState(false)

  const request = async () => {
    if (!email.trim()) {
      toast.error('enter an email address')
      return
    }
    setBusy(true)
    try {
      const { status, message, error } = await verifyPost(
        verifyEndpoint(
          import.meta.env.VITE_VERIFY_EMAIL_ADD,
          import.meta.env.VITE_VERIFY_EMAIL_ADD_LIVE,
        ),
        { email: email.trim() },
      )
      if (status) {
        toast.success(message || 'code sent to added email')
        setStage('sent')
      } else {
        toast.error(error || message || 'could not send code')
      }
    } catch (e) {
      console.log(e, 'error')
      toast.error('could not send code')
    } finally {
      setBusy(false)
    }
  }

  const confirm = async () => {
    if (!otp.trim()) {
      toast.error('enter the code')
      return
    }
    setBusy(true)
    try {
      const { status, message, error } = await verifyPost(
        verifyEndpoint(
          import.meta.env.VITE_VERIFY_EMAIL_ADD_CONFIRM,
          import.meta.env.VITE_VERIFY_EMAIL_ADD_CONFIRM_LIVE,
        ),
        { otp: otp.trim() },
      )
      if (status) {
        toast.success(message || 'email added')
        setStage('idle')
        setOtp('')
        setEmail('')
        onDone()
      } else {
        toast.error(error || message || 'could not confirm')
      }
    } catch (e) {
      console.log(e, 'error')
      toast.error('could not confirm')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-sand-100/45">
          Add another email
        </span>
        <input
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="assistant@example.com"
          className={otpInputClass}
        />
      </label>

      {stage === 'sent' && (
        <label className="block">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-sand-100/45">
            Code sent to added email
          </span>
          <input
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            placeholder="123456"
            className={otpInputClass}
          />
        </label>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={verifyBtnClass}
          disabled={busy}
          onClick={stage === 'idle' ? request : confirm}
        >
          <Plus className="size-4" />
          {busy ? 'working…' : stage === 'idle' ? 'Send code' : 'Confirm email'}
        </button>
        {stage === 'sent' && (
          <button
            type="button"
            className={verifyGhostBtnClass}
            disabled={busy}
            onClick={() => { setStage('idle'); setOtp(''); setEmail('') }}
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  )
}