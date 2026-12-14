import { useState } from "react";
import {
  Save
} from "lucide-react";
import { toast, Toaster } from "sonner";
import { useNavigate, redirect  } from "@tanstack/react-router";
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

export function TelephoneChangeFlow({ onDone }: { onDone: () => void }) {
  const [telephone, setTelephone] = useState('')
  const [otp, setOtp] = useState('')
  const [stage, setStage] = useState<'idle' | 'sent'>('idle')
  const [busy, setBusy] = useState(false)

  const navigate = useNavigate();
  const request = async () => {
    if (!telephone.trim()) {
      toast.error('enter a telephone number')
      return
    }
    setBusy(true)
    try {
      // console.log(import.meta.env.VITE_VERIFY_TELEPHONE_CHANGE)
      const { status, message, error } = await verifyPost(
        verifyEndpoint(
          import.meta.env.VITE_VERIFY_TELEPHONE_CHANGE,
          import.meta.env.VITE_VERIFY_TELEPHONE_CHANGE_LIVE,
        ),
        { telephone: telephone.trim() },
      )
      if (status) {
        toast.success(message || 'code sent to primary email')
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
      const { status, state, message, error } = await verifyPost(
        verifyEndpoint(
          import.meta.env.VITE_VERIFY_TELEPHONE_CHANGE_CONFIRM,
          import.meta.env.VITE_VERIFY_TELEPHONE_CHANGE_CONFIRM_LIVE,
        ),
        { otp: otp.trim() },
      )
      if (status) {
        toast.success(message || 'telephone updated - signing you out')
        // setStage('idle')
        // setOtp('')
        // setTelephone('')
        // onDone()
        const res = await fetch(
          `${
            import.meta.env.VITE_ENVIRONMENT === 'development'
              ? import.meta.env.VITE_STUDIO_SIGN_OUT
              : import.meta.env.VITE_STUDIO_SIGN_OUT_LIVE
          }`,
          {
            method: 'GET',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'x-api-key': import.meta.env.VITE_API_KEY,
            },
          },
        )

        const { status } = await res.json()

        if(status === true){
          navigate({
            to:"/signin"
          })
          return
        }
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
    <div className="mt-4 space-y-3">
      <label className="block">
        <span className="text-xs font-semibold uppercase tracking-[0.14em] text-sand-100/45">
          New telephone
        </span>
        <input
          value={telephone}
          onChange={(e) => setTelephone(e.target.value)}
          placeholder="254712345678"
          className={otpInputClass}
        />
      </label>

      {stage === 'sent' && (
        <label className="block">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-sand-100/45">
            Code sent to primary email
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
          <Save className="size-4" />
          {busy ? 'working…' : stage === 'idle' ? 'Send code' : 'Confirm change'}
        </button>
        {stage === 'sent' && (
          <button
            type="button"
            className={verifyGhostBtnClass}
            disabled={busy}
            onClick={() => { setStage('idle'); setOtp('') }}
          >
            Cancel
          </button>
        )}
      </div>
    </div>
  )
}