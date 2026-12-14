import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AuthShell } from "./../components/AuthShell";
import { Input } from "./../components/ui/input";
import { Label } from "./../components/ui/label";
import { Button } from "./../components/ui/button";
import { toast, Toaster } from "sonner";
import { hasSqlInjection, validateFormSecurity } from "../lib/formSecurity";
import {
  MONETIZATION_POLICY_VERSION,
  MonetizationPolicyAgreement,
} from "../components/MonetizationPolicyAgreement";

export const Route = createFileRoute("/signup")({
  head: () => ({
    meta: [
      { title: "Sign Up — Alkebulan" },
      { name: "description", content: "Create your Studio. Create Art. Create Identity" },
      { property: "og:title", content: "Sign Up — Eden" },
      { property: "og:description", content: "Create your Eden account." },
    ],
  }),
  component: SignUp,
});

const schema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(80, "Name is too long")
      .refine((v) => !hasSqlInjection(v), "Invalid SQL injection pattern detected in studio name"),
    phone: z
      .string()
      .trim()
      .regex(/^254\d{9}$/, "Phone must be in the format 254xxxxxxxxx")
      .refine((v) => !hasSqlInjection(v), "Invalid characters detected in telephone"),
    password: z
      .string()
      .min(6, "Password must be at least 6 characters")
      .max(72, "Password is too long")
      .refine((v) => !hasSqlInjection(v), "Invalid SQL injection pattern detected in password"),
    confirmPassword: z
      .string()
      .refine((v) => !hasSqlInjection(v), "Invalid SQL injection pattern detected in password confirmation"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

function SignUp() {
  const [name, setName] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [confirmPassword, setConfirmPassword] = useState<string>("");
  const [agreedToPolicy, setAgreedToPolicy] = useState<boolean>(false);
  const [honeypot, setHoneypot] = useState<string>("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(false);

  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    const sec = validateFormSecurity({ name, phone, password, confirmPassword }, honeypot);
    if (!sec.safe) {
      setErrors(sec.fieldErrors);
      setLoading(false);
      toast.error(sec.message || "Security validation failed");
      return;
    }

    const result = schema.safeParse({ name, phone, password, confirmPassword });
    const fieldErrors: Record<string, string> = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] || "name");
        if (!fieldErrors[key]) fieldErrors[key] = issue.message;
      }
    }
    if (!agreedToPolicy) {
      fieldErrors.policy = "You must agree to the Eden Monetization Policy & Agreement to register";
    }
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      if (fieldErrors.policy) toast.error(fieldErrors.policy);
      setLoading(false);
      return;
    }
    setErrors({});

    try {
      const res = await fetch(
        `${import.meta.env.VITE_ENVIRONMENT === "development" ? import.meta.env.VITE_SIGN_UP : import.meta.env.VITE_SIGN_UP_LIVE}`,
        {
          method: "POST",
          credentials: "include",
          body: JSON.stringify({
            name: name.trim(),
            password,
            confirmPassword,
            telephone: phone.trim(),
            accept_monetization_policy: agreedToPolicy,
            monetization_policy_version: MONETIZATION_POLICY_VERSION,
            honeypot,
          }),
          headers: {
            "Content-Type": "application/json",
            "x-api-key": import.meta.env.VITE_API_KEY,
          },
        },
      );

      const { status, error, message } = await res.json();

      setLoading(false);
      if (error) {
        toast.error("Retry: " + error);
        return;
      }

      if (status) {
        toast.success(message);
        toast.success("Account created! Lights, camera, action.");
        navigate({
          to: "/signin",
        });
      } else {
        toast.error(message);
      }
    } catch {
      setLoading(false);
      toast.error("Could not create studio. Try again later.");
    }
  }

  return (
    <>
      <Toaster richColors position="top-center" />
      <AuthShell title="Sign Up" subtitle="Reshape the Narrative.">
        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {/* Honeypot anti-bot trap field */}
          <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0">
            <Label htmlFor="studio_website_hp">Website</Label>
            <input
              id="studio_website_hp"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="name">Studio Name</Label>
            <Input
              id="name"
              type="text"
              placeholder="Independent Studios"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">Telephone</Label>
            <Input
              id="phone"
              type="tel"
              placeholder="254712345678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            {errors.phone ? (
              <p className="text-xs text-destructive">{errors.phone}</p>
            ) : (
              <p className="text-xs text-muted-foreground">Format: 254 followed by 9 digits</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {errors.password && <p className="text-xs text-destructive">{errors.password}</p>}
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirm Password</Label>
            <Input
              id="confirmPassword"
              type="password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            {errors.confirmPassword && <p className="text-xs text-destructive">{errors.confirmPassword}</p>}
          </div>

          <MonetizationPolicyAgreement
            agreed={agreedToPolicy}
            onChange={(val) => {
              setAgreedToPolicy(val);
              if (val) setErrors((prev) => ({ ...prev, policy: "" }));
            }}
            accountType="studio"
            error={errors.policy}
          />

          <Button
            type="submit"
            disabled={loading || !agreedToPolicy}
            className="w-full uppercase tracking-widest"
            style={{ background: "var(--gradient-primary)", boxShadow: "var(--shadow-glow)" }}
          >
            {loading ? "Creating Studio..." : "Create Studio"}
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link to="/signin" className="font-semibold text-accent hover:underline">
            Sign in
          </Link>
        </p>
      </AuthShell>
    </>
  );
}
