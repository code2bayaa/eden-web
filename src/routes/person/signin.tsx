import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AuthShell } from "./../../components/AuthShell";
import { Input } from "./../../components/ui/input";
import { Label } from "./../../components/ui/label";
import { Button } from "./../../components/ui/button";
import { toast, Toaster } from "sonner";
import { hasSqlInjection, validateFormSecurity } from "./../../lib/formSecurity";

export const Route = createFileRoute("/person/signin")({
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
      { title: "Business & Actor Sign In — EDEN" },
      {
        name: "description",
        content:
          "Sign in to your EDEN Business or Actor account with your telephone number and password.",
      },
      { property: "og:title", content: "Business & Actor Sign In — EDEN" },
      {
        property: "og:description",
        content: "Sign in to your EDEN Business / Actor dashboard.",
      },
    ],
  }),
  component: PersonSignIn,
});

const signInSchema = z.object({
  telephone: z
    .string()
    .trim()
    .min(9, "Enter your registered telephone number")
    .refine((v) => !hasSqlInjection(v), "Invalid characters or SQL injection pattern detected in telephone"),
  password: z
    .string()
    .min(4, "Password must be at least 4 characters")
    .refine((v) => !hasSqlInjection(v), "Invalid characters or SQL injection pattern detected in password"),
});

export async function PersonAuthentication() {
  try {
    const res = await fetch(
      `${
        import.meta.env.VITE_ENVIRONMENT === "development"
          ? import.meta.env.VITE_PERSON_AUTHENTICATION
          : import.meta.env.VITE_PERSON_AUTHENTICATION_LIVE
      }`,
      {
        method: "GET",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": import.meta.env.VITE_API_KEY,
        },
      },
    );

    const { status } = await res.json();
    return Boolean(status);
  } catch {
    return false;
  }
}

function PersonSignIn() {
  const [telephone, setTelephone] = useState("");
  const [password, setPassword] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState<boolean>(false);
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);

    const sec = validateFormSecurity({ telephone, password }, honeypot);
    if (!sec.safe) {
      setErrors(sec.fieldErrors);
      setLoading(false);
      toast.error(sec.message || "Security validation failed");
      return;
    }

    const result = signInSchema.safeParse({ telephone, password });
    if (!result.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0] || "telephone");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setErrors(nextErrors);
      setLoading(false);
      return;
    }
    setErrors({});

    try {
      const res = await fetch(
        `${
          import.meta.env.VITE_ENVIRONMENT === "development"
            ? import.meta.env.VITE_PERSON_SIGN_IN
            : import.meta.env.VITE_PERSON_SIGN_IN_LIVE
        }`,
        {
          method: "POST",
          credentials: "include",
          body: JSON.stringify({ telephone, password, honeypot }),
          headers: {
            "Content-Type": "application/json",
            "x-api-key": import.meta.env.VITE_API_KEY,
          },
        },
      );

      const { status, message, error } = await res.json();
      setLoading(false);

      if (error) {
        toast.error("Retry: " + error);
        return;
      }

      if (status) {
        toast.success("Welcome back to EDEN.");
        navigate({ to: "/person/dashboard" });
        return;
      }

      toast.error(message || "Incorrect telephone or password");
    } catch {
      setLoading(false);
      toast.error("Could not reach the garden. Try again later.");
    }
  }

  return (
    <AuthShell
      title="Business & Person"
      subtitle="Creators, Cast & Crew — Sign in with your telephone and password."
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* Honeypot anti-bot trap field */}
        <div aria-hidden="true" className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0">
          <Label htmlFor="person_signin_website_hp">Website</Label>
          <input
            id="person_signin_website_hp"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="telephone">Telephone</Label>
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

        <div className="space-y-2">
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

        <Button
          type="submit"
          disabled={loading}
          className="w-full uppercase tracking-widest"
          style={{
            background: "var(--gradient-primary)",
            boxShadow: "var(--shadow-glow)",
          }}
        >
          {loading ? "Signing In..." : "Sign In"}
        </Button>
      </form>

      <div className="mt-6 space-y-2 text-center text-sm text-muted-foreground">
        <p>
          New Business or Actor account?{" "}
          <Link
            to="/person/signup"
            className="font-semibold text-accent hover:underline"
          >
            Register here
          </Link>
        </p>
        <p>
          Run a studio instead?{" "}
          <Link
            to="/signin"
            className="font-semibold text-accent hover:underline"
          >
            Studio sign in
          </Link>
        </p>
      </div>
      <Toaster richColors position="top-center" />
    </AuthShell>
  );
}
