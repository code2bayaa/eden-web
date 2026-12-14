import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AuthShell } from "./../../components/AuthShell";
import { Input } from "./../../components/ui/input";
import { Label } from "./../../components/ui/label";
import { Button } from "./../../components/ui/button";
import { toast, Toaster } from "sonner";
import { PersonAuthentication } from "./signin";
import { hasSqlInjection, validateFormSecurity } from "./../../lib/formSecurity";
import {
  MONETIZATION_POLICY_VERSION,
  MonetizationPolicyAgreement,
} from "./../../components/MonetizationPolicyAgreement";

export const Route = createFileRoute("/person/signup")({
  beforeLoad: async () => {
    const isLoggedIn = await PersonAuthentication();

    if (isLoggedIn) {
      throw redirect({
        to: "/person/dashboard",
      });
    }
  },
  head: () => ({
    meta: [
      { title: "Business & Actor Registration — EDEN" },
      {
        name: "description",
        content:
          "Register your EDEN Business or Actor account using your UKO user email or studio-registered actor email.",
      },
      { property: "og:title", content: "Business & Actor Registration — EDEN" },
      {
        property: "og:description",
        content:
          "Unified registration for EDEN Business and Cast/Crew accounts.",
      },
    ],
  }),
  component: PersonSignUp,
});

const signUpSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .refine((v) => !hasSqlInjection(v), "Invalid SQL injection pattern detected in name"),
    email: z
      .string()
      .trim()
      .email("Enter a valid email address")
      .refine((v) => !hasSqlInjection(v), "Invalid SQL injection pattern detected in email"),
    telephone: z
      .string()
      .trim()
      .regex(
        /^((254|255|258|243|266|233|20|251)|0)(7\d{8}|6\d{8}|8\d{8}|9\d{8}|2\d{8}|1\d{9}|1\d{8})$/,
        "Enter a valid telephone number (e.g. 0712345678 or 254712345678)",
      )
      .refine((v) => !hasSqlInjection(v), "Invalid characters detected in telephone"),
    password: z
      .string()
      .min(4, "Password must be at least 4 characters")
      .refine((v) => !hasSqlInjection(v), "Invalid SQL injection pattern detected in password"),
    confirmPassword: z
      .string()
      .refine((v) => !hasSqlInjection(v), "Invalid SQL injection pattern detected in password confirmation"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

function PersonSignUp() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [telephone, setTelephone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [agreedToPolicy, setAgreedToPolicy] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(false);
  const navigate = useNavigate();

  const signupUrl =
    import.meta.env.VITE_ENVIRONMENT === "development"
      ? import.meta.env.VITE_PERSON_SIGN_UP || "http://localhost:5005/person/signup"
      : import.meta.env.VITE_PERSON_SIGN_UP_LIVE || "https://entry.uko-app.co.ke/person/signup";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    const sec = validateFormSecurity(
      { name, email, telephone, password, confirmPassword },
      honeypot,
    );
    if (!sec.safe) {
      setErrors(sec.fieldErrors);
      setLoading(false);
      toast.error(sec.message || "Security validation failed");
      return;
    }

    const result = signUpSchema.safeParse({
      name,
      email,
      telephone,
      password,
      confirmPassword,
    });

    const nextErrors: Record<string, string> = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] || "email");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
    }
    if (!agreedToPolicy) {
      nextErrors.policy = "You must agree to the Eden Monetization Policy & Agreement to register";
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      if (nextErrors.policy) toast.error(nextErrors.policy);
      setLoading(false);
      return;
    }
    setErrors({});

    try {
      const res = await fetch(signupUrl, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": import.meta.env.VITE_API_KEY,
        },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          telephone: telephone.trim(),
          password,
          accept_monetization_policy: agreedToPolicy,
          monetization_policy_version: MONETIZATION_POLICY_VERSION,
          honeypot,
        }),
      });

      const json = await res.json();
      setLoading(false);

      if (!json.status) {
        toast.error(json.message || json.error || "Could not complete registration");
        return;
      }

      const linkedSources: string[] = [];
      if (Number(json.data?.users_id) > 0) linkedSources.push("UKO User");
      if (Number(json.data?.person_id) > 0) linkedSources.push("Actor Profile");

      toast.success(
        linkedSources.length > 0
          ? `Account registered and linked (${linkedSources.join(" & ")}). Please sign in.`
          : json.message || "Account registered! Please sign in.",
      );

      setTimeout(() => {
        navigate({ to: "/person/signin" });
      }, 900);
    } catch {
      setLoading(false);
      toast.error("Could not reach the garden. Try again later.");
    }
  }

  return (
    <AuthShell
      title="Business | Person"
      subtitle="Register with your UKO account email or Studio Actor email."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Honeypot anti-bot trap field */}
        <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0">
          <Label htmlFor="person_signup_website_hp">Website</Label>
          <input
            id="person_signup_website_hp"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="name">Full Name / Business Name</Label>
          <Input
            id="name"
            type="text"
            placeholder="Your name or business handle"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {errors.name && (
            <p className="text-xs text-destructive">{errors.name}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="email">Email (UKO User or Studio Actor Email)</Label>
          <Input
            id="email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <p className="text-[11px] text-muted-foreground">
            We match this email against your UKO account and/or studio actor profile.
          </p>
          {errors.email && (
            <p className="text-xs text-destructive">{errors.email}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="telephone">
            Telephone (Sign-In &amp; Mobile Money Payouts)
          </Label>
          <Input
            id="telephone"
            type="tel"
            placeholder="0712345678"
            value={telephone}
            onChange={(e) => setTelephone(e.target.value)}
          />
          {errors.telephone && (
            <p className="text-xs text-destructive">{errors.telephone}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {errors.password && (
            <p className="text-xs text-destructive">{errors.password}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="confirmPassword">Confirm Password</Label>
          <Input
            id="confirmPassword"
            type="password"
            placeholder="••••••••"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
          {errors.confirmPassword && (
            <p className="text-xs text-destructive">{errors.confirmPassword}</p>
          )}
        </div>

        <MonetizationPolicyAgreement
          agreed={agreedToPolicy}
          onChange={(val) => {
            setAgreedToPolicy(val);
            if (val) setErrors((prev) => ({ ...prev, policy: "" }));
          }}
          accountType="business"
          error={errors.policy}
        />

        <Button
          type="submit"
          disabled={loading || !agreedToPolicy}
          className="w-full uppercase tracking-widest"
          style={{
            background: "var(--gradient-primary)",
            boxShadow: "var(--shadow-glow)",
          }}
        >
          {loading ? "Registering Account..." : "Register Business / Person"}
        </Button>
      </form>

      <div className="mt-6 space-y-2 text-center text-sm text-muted-foreground">
        <p>
          Already registered?{" "}
          <Link
            to="/person/signin"
            className="font-semibold text-accent hover:underline"
          >
            Sign in with telephone &amp; password
          </Link>
        </p>
        <p>
          Registering a film studio instead?{" "}
          <Link
            to="/signup"
            className="font-semibold text-accent hover:underline"
          >
            Studio sign up
          </Link>
        </p>
      </div>
      <Toaster richColors position="top-center" />
    </AuthShell>
  );
}
