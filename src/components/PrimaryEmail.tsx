import { useState } from "react";
import {
  Save
} from "lucide-react";
import { toast, Toaster } from "sonner";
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

export function PrimaryEmailFlow({ state, onDone }: { state: any; onDone: () => void }) {
  const [email, setEmail] = useState(state?.primary_email || '')
  const [otp, setOtp] = useState('')
  const [stage, setStage] = useState<'idle' | 'sent'>('idle')
  const [busy, setBusy] = useState(false)

  const request = async () => {
    if (!email.trim()) {
      toast.error('enter an email address')
      return
    }
    setBusy(true)
    console.log(import.meta.env.VITE_VERIFY_EMAIL_PRIMARY,"primary")
    try {
      const { status, message, error } = await verifyPost(
        verifyEndpoint(
          import.meta.env.VITE_VERIFY_EMAIL_PRIMARY,
          import.meta.env.VITE_VERIFY_EMAIL_PRIMARY_LIVE,
        ),
        { email: email.trim() },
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
      const { status, message, error } = await verifyPost(
        verifyEndpoint(
          import.meta.env.VITE_VERIFY_EMAIL_PRIMARY_CONFIRM,
          import.meta.env.VITE_VERIFY_EMAIL_PRIMARY_CONFIRM_LIVE,
        ),
        { otp: otp.trim() },
      )
      if (status) {
        toast.success(message || 'primary email updated')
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

  const confirmPrimary = async () => {
    if (!otp.trim()) {
      toast.error('enter the code')
      return
    }
    setBusy(true)
    try {
      const { status, message, error } = await verifyPost(
        verifyEndpoint(
          import.meta.env.VITE_UPDATE_EMAIL_PRIMARY_CONFIRM,
          import.meta.env.VITE_UPDATE_EMAIL_PRIMARY_CONFIRM_LIVE,
        ),
        { otp: otp.trim() },
      )
      if (status) {
        toast.success(message || 'primary email updated')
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

  const ADDITIONAL = ({email}:{email:string}) => {
    const [disable,setDisable] = useState<boolean>(false)
    const request = async () => {
      if (!email.trim()) {
        toast.error('enter an email address')
        return
      }
      setDisable(true)
      // console.log(import.meta.env.VITE_VERIFY_EMAIL_PRIMARY,"primary")
      try {
        const { status, message, error } = await verifyPost(
          verifyEndpoint(
            import.meta.env.VITE_UPDATE_EMAIL_PRIMARY,
            import.meta.env.VITE_UPDATE_EMAIL_PRIMARY_LIVE,
          ),
          { email: email.trim() },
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
        setDisable(false)
      }
    }
    return (
      <div className="flex flex-wrap gap-2">
        <label className="block">
          {email}
        </label>
        <button
          type="button"
          disabled={disable}
          className={verifyBtnClass}
          onClick={request}
        >
          {
            disable ?
              "changing..."
            :
              "update"
          }
        </button>
      </div>      
    )
  }
  return (
    <div className="mt-4 space-y-3">
      {
        state.primary_email && state.primary_email_verified === true ? 
        <>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sand-100/45">
            change primary email
          </p>
          {
            state.additional_emails && state.additional_emails.length > 0 ? 
              state.additional_emails.map(({email,verified}:{email:string,verified:boolean}) =>
                <ADDITIONAL email={email} key={email} />
              )
            :
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-sand-100/45">
                add additional emails first
              </p>
          }
          {stage === 'sent' && (
            <>
              <label className="block">
                <span className="text-xs font-semibold uppercase tracking-[0.14em] text-sand-100/45">
                  Code sent to {state.primary_email || 'the address above'}
                </span>
                <input
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="123456"
                  className={otpInputClass}
                />
              </label>
              <button
                type="button"
                className={verifyBtnClass}
                disabled={busy}
                onClick={confirmPrimary}
              >
                <Save className="size-4" />
                {busy ? 'confirming...' : 'Confirm'}
              </button>
            </>
          )}

        </>
        :
        <>
          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-sand-100/45">
              Add primary email
            </span>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="studio@example.com"
              className={otpInputClass}
            />
          </label>
          {stage === 'sent' && (
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-sand-100/45">
                Code sent to {state.primary_email || 'the address above'}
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
              {busy ? 'working…' : stage === 'idle' ? 'Send code' : 'Confirm'}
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
        </>
      }

    </div>
  )
}