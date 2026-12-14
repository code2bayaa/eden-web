import { useState } from "react";
import { CheckCircle2, FileText, ShieldCheck, X } from "lucide-react";

export const MONETIZATION_POLICY_VERSION = "2026-01";

interface MonetizationPolicyAgreementProps {
  agreed: boolean;
  onChange: (agreed: boolean) => void;
  accountType?: "studio" | "business";
  error?: string;
}

const POLICY_SECTIONS = [
  {
    title: "1. Monetization Revenue Streams",
    body: "Eligible accounts on Eden / UKO earn from three revenue pools: (a) Paid subscriptions & purchased credits, (b) Google Ads reward impressions, and (c) UKOshop Ads. Earnings are calculated monthly from verified credit usage attributed to your content, watch parties, and offline download shares.",
  },
  {
    title: "2. Revenue Sharing Ratios",
    body: "Revenue is distributed from each monthly pool based on your share of collected credits according to platform ratios: Studios (2:3 Studio to UKO), Business & Actor accounts (2:3 Account to UKO), and Offline Download Shares (40% Business Account, 30% Studio/Producer, 30% UKO). Ratios and credit weights may be updated with prior notice.",
  },
  {
    title: "3. Monthly Qualification, Settlement & Probation",
    body: "Monthly earnings are credited as passive balance first. When your account meets all monthly monetization targets (content uploads, views, engagement, and verified contacts), passive earnings move to active withdrawable balance on the scheduled settlement date. Accounts that have not met monthly targets have a 5-day probation window after settlement; if targets remain unmet, passive earnings revert to the platform under the admin grant policy.",
  },
  {
    title: "4. Mobile Money Verification (M-PESA Safaricom or Airtel Money)",
    body: "To prevent fraud and enable payouts, you verify your mobile money number using a KES 50 check via either M-PESA (Safaricom) or Airtel Money. Verification on one provider is sufficient — once verified on your chosen provider, that single provider is linked to your account for payouts and the other provider is not required.",
  },
  {
    title: "5. Payouts, Integrity & Compliance",
    body: "Withdrawals require verified contact details (email and your verified M-PESA Safaricom or Airtel Money number) and a minimum active wallet balance. Artificial inflation of views, clicks, downloads, or credits, copyright infringement, or policy violations may result in withheld payouts or account suspension.",
  },
];

export function MonetizationPolicyAgreement({
  agreed,
  onChange,
  accountType = "studio",
  error,
}: MonetizationPolicyAgreementProps) {
  const [modalOpen, setModalOpen] = useState(false);

  const labelTarget =
    accountType === "business" ? "Business / Person" : "Studio";

  return (
    <div className="space-y-2">
      <div className="rounded-lg border border-border bg-white/[0.03] p-3.5">
        <div className="flex items-start gap-2.5">
          <input
            id="monetization-policy-agree"
            type="checkbox"
            checked={agreed}
            onChange={(e) => onChange(e.target.checked)}
            className="mt-0.5 size-4 shrink-0 cursor-pointer rounded border-border accent-teal-400"
          />
          <label
            htmlFor="monetization-policy-agree"
            className="cursor-pointer text-xs leading-relaxed text-muted-foreground"
          >
            I have read and agree to the{" "}
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1 font-semibold text-accent underline-offset-2 hover:underline"
            >
              <FileText className="inline size-3" />
              Eden Monetization Policy &amp; Agreement
            </button>{" "}
            for {labelTarget} accounts, including monthly qualification rules,
            revenue splits, probation settlement, and single-provider mobile
            money verification (M-PESA Safaricom or Airtel Money).
          </label>
        </div>
        {agreed && (
          <p className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
            <CheckCircle2 className="size-3.5" />
            Monetization policy accepted (v{MONETIZATION_POLICY_VERSION})
          </p>
        )}
      </div>

      {error && <p className="text-xs text-destructive">{error}</p>}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="monetization-policy-title"
        >
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-white/15 bg-[#12141a] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="size-5 text-teal-300" />
                <div>
                  <h2
                    id="monetization-policy-title"
                    className="text-base font-semibold text-white"
                  >
                    Eden Monetization Policy &amp; Agreement
                  </h2>
                  <p className="text-[11px] text-white/55">
                    Version {MONETIZATION_POLICY_VERSION} · Required for account registration
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close policy modal"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1.5 text-white/60 transition hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs leading-relaxed text-white/80">
              <p className="text-white/70">
                By registering a {labelTarget} account on Eden (UKO), you agree to
                the monetization terms and payout rules below:
              </p>
              {POLICY_SECTIONS.map((sec) => (
                <section key={sec.title} className="space-y-1">
                  <h3 className="text-xs font-semibold text-teal-200">
                    {sec.title}
                  </h3>
                  <p className="text-white/75">{sec.body}</p>
                </section>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-white/10 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md border border-white/15 px-3.5 py-2 text-xs font-semibold text-white/80 transition hover:bg-white/[0.06]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(true);
                  setModalOpen(false);
                }}
                className="inline-flex items-center gap-1.5 rounded-md bg-teal-400 px-4 py-2 text-xs font-bold text-[#111317] transition hover:bg-teal-300"
              >
                <CheckCircle2 className="size-3.5" />
                I Agree &amp; Accept
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
