import { useEffect, useState } from "react";
import {
  UsersRound,
  Mail,
  MailOpen
} from "lucide-react";
import { toast } from "sonner";
import { AddEmailFlow } from "./AddEmail";
import { TelephoneMpesaVerify } from "./TelephoneVerify";
import { TelephoneChangeFlow } from "./TelephoneChange";
import { PrimaryEmailFlow } from "./PrimaryEmail";
import { detectPayModeFromPhone } from "../lib/phoneCarrier";

const verifyEndpoint = (dev?: string, live?: string) =>
  import.meta.env.VITE_ENVIRONMENT === 'development' ? dev : live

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

async function removeEmail(email: string) {
  try {
    const { status, message, error } = await verifyPost(
      verifyEndpoint(
        import.meta.env.VITE_VERIFY_EMAIL_REMOVE,
        import.meta.env.VITE_VERIFY_EMAIL_REMOVE_LIVE,
      ),
      { email },
    )
    if (status) toast.success(message || 'email removed')
    else toast.error(error || message || 'could not remove email')
  } catch (e) {
    console.log(e, 'error')
    toast.error('could not remove email')
  }
}

export function VerificationWorkspace() {
  const [state, setState] = useState<any>(null)

  const endpoint = (d:string,l:string) =>
    import.meta.env.VITE_ENVIRONMENT === 'development' ? d : l

  const load = async () => {
    const res = await fetch(endpoint(
      import.meta.env.VITE_VERIFY_STATUS,
      import.meta.env.VITE_VERIFY_STATUS_LIVE
    ), { credentials:'include', headers:{ 'x-api-key':import.meta.env.VITE_API_KEY } })
    const { status, data } = await res.json()
    if (status) setState(data)
  }
  useEffect(() => { load() }, [])

  if (!state) return <p className="text-sand-100/50">loading…</p>

  const verifiedProvider = state.telephone_verified
    ? (state.telephone_mode === 'airtel' || (!state.telephone_mode && detectPayModeFromPhone(state.telephone) === 'airtel')
        ? 'Airtel Money'
        : 'M-PESA (Safaricom)')
    : null

  return (
    <section className="grid gap-4 xl:grid-cols-2">
      {/* Telephone card */}
      <article className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
        <header className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-md border border-teal-300/20 bg-teal-300/10 text-teal-200">
            <UsersRound className="size-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">Telephone</p>
            <h2 className="text-lg font-semibold text-white">{state.telephone}</h2>
          </div>
          {state.telephone_verified
            ? <span className="ml-auto rounded border border-teal-300/25 bg-teal-300/10 px-2 py-1 text-[11px] font-bold text-teal-100">VERIFIED · {verifiedProvider}</span>
            : <span className="ml-auto rounded border border-clay-400/40 px-2 py-1 text-[11px] font-bold text-clay-200">UNVERIFIED</span>}
        </header>
        {state.telephone_verified ? (
          <p className="mt-4 text-xs text-teal-100/75">
            Verified via <span className="font-semibold text-white">{verifiedProvider}</span>. One mobile money provider is sufficient for payouts.
          </p>
        ) : (
          <TelephoneMpesaVerify onDone={load} />
        )}
        <TelephoneChangeFlow onDone={load} />
      </article>

      {/* Primary email card */}
      <article className="rounded-lg border border-white/10 bg-white/[0.035] p-5">
        <header className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-md border border-clay-300/25 bg-clay-500/15 text-clay-200">
            <Mail className="size-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">Primary email</p>
            <h2 className="text-lg font-semibold text-white">{state.primary_email || "—"}</h2>
          </div>
          {state.primary_email_verified === true
            ? <span className="ml-auto rounded border border-teal-300/25 bg-teal-300/10 px-2 py-1 text-[11px] font-bold text-teal-100">VERIFIED</span>
            : <span className="ml-auto rounded border border-clay-400/40 px-2 py-1 text-[11px] font-bold text-clay-200">UNVERIFIED</span>}
        </header>
        <PrimaryEmailFlow state={state} onDone={load} />
      </article>

      {/* Additional emails card */}
      <article className="rounded-lg border border-white/10 bg-white/[0.035] p-5 xl:col-span-2">
        <header className="mb-4 flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-md border border-teal-300/20 bg-teal-300/10 text-teal-200">
            <MailOpen className="size-5" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-clay-400">Additional emails</p>
            <h2 className="text-lg font-semibold text-white">More places we can reach you</h2>
          </div>
        </header>
        <ul className="mb-4 divide-y divide-white/10">
          {state.additional_emails.map((e:any) => (
            <li key={e.email} className="flex items-center justify-between py-2">
              <span className="text-sm text-sand-100/70">{e.email}</span>
              <button
                onClick={() => removeEmail(e.email).then(load)}
                className="rounded border border-red-300/25 bg-red-400/10 px-2 py-1 text-xs text-red-100 hover:bg-red-400/15"
              >Remove</button>
            </li>
          ))}
          {state.additional_emails.length === 0 && (
            <li className="py-2 text-sm text-sand-100/42">No additional emails yet.</li>
          )}
        </ul>
        <AddEmailFlow pending={state.pending.email_add} onDone={load} />
      </article>
    </section>
  )
}
