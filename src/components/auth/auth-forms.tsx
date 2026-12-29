"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent, type ReactNode } from "react";
import { TextInput } from "@/components/ui/field";
import { btnPrimary, btnSecondary } from "@/components/ui/styles";
import { ApiError, api } from "@/lib/http";
import { safeNextPath } from "@/lib/safe-redirect";
import { forgotPasswordSchema, loginSchema, resetPasswordSchema, signupSchema } from "@/types/schemas";

const GOOGLE_ERRORS: Record<string, string> = {
  google_not_configured: "Google sign-in isn't set up yet. Use email and password.",
  google_state: "Google sign-in expired. Please try again.",
  google_conflict: "This address already has an account. Log in with the original method to continue.",
  google_failed: "Google sign-in failed. Please try again or use email and password.",
};

/** Maps zod issues to a field -> message record, matching the API's shape. */
function zodFields(error: { issues: { path: PropertyKey[]; message: string }[] }): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of error.issues) out[String(i.path[0] ?? "form")] ??= i.message;
  return out;
}

function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="auth-card w-full max-w-sm rounded-sm border border-rule bg-surface p-7 dark:border-rule dark:bg-surface">
      <h1 className="font-display text-4xl font-normal tracking-tight">{title}</h1>
      <p className="mt-1 text-sm text-muted dark:text-muted">{subtitle}</p>
      <div className="mt-6">{children}</div>
      <div className="mt-6 text-center text-sm text-muted dark:text-muted">{footer}</div>
    </div>
  );
}

function GoogleButton() {
  const params = useSearchParams();
  const err = params.get("error");
  return (
    <div className="space-y-3">
      <a href={params.get("next") === "/join" ? "/api/auth/google?next=/join" : "/api/auth/google"} className={`${btnSecondary} w-full`}>
        <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.2l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6C12.3 13.2 17.7 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
          <path fill="#FBBC05" d="M10.4 28.8c-.5-1.4-.8-2.9-.8-4.8s.3-3.4.8-4.8l-7.8-6C.9 16.5 0 20.1 0 24s.9 7.5 2.6 10.8l7.8-6z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.8 2.3-8.3 2.3-6.3 0-11.7-4.2-13.6-10l-7.8 6C6.5 42.6 14.6 48 24 48z" />
        </svg>
        Continue with Google
      </a>
      {err && GOOGLE_ERRORS[err] && (
        <p role="alert" className="text-sm text-danger dark:text-danger">{GOOGLE_ERRORS[err]}</p>
      )}
    </div>
  );
}

function Divider() {
  return (
    <div className="flex items-center gap-3 text-xs text-muted">
      <span className="h-px flex-1 bg-paper-2 dark:bg-paper-2" />
      or
      <span className="h-px flex-1 bg-paper-2 dark:bg-paper-2" />
    </div>
  );
}

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [fields, setFields] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = loginSchema.safeParse(fields);
    if (!parsed.success) return setErrors(zodFields(parsed.error));
    setErrors({});
    setBusy(true);
    try {
      await api("/api/auth/login", { method: "POST", body: parsed.data });
      const next = params.get("next");
      router.replace(safeNextPath(next, "/teams"));
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to see your tasks."
      footer={
        <>
          New here? <Link href={params.get("next") === "/join" ? "/signup?next=/join" : "/signup"} className="font-medium text-accent hover:underline dark:text-accent">Create an account</Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {params.get("expired") === "1" && !formError && (
          <p className="rounded-sm border border-rule px-3 py-2 text-sm text-ink">Your session ended. Log in again to continue.</p>
        )}
        {formError && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger dark:bg-danger/15 dark:text-danger">{formError}</p>}
        <TextInput label="Email" type="email" autoComplete="email" value={fields.email} onChange={(e) => setFields({ ...fields, email: e.target.value })} error={errors.email} />
        <TextInput label="Password" type="password" autoComplete="current-password" value={fields.password} onChange={(e) => setFields({ ...fields, password: e.target.value })} error={errors.password} />
        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-sm text-accent hover:underline dark:text-accent">Forgot password?</Link>
        </div>
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>{busy ? "Logging in…" : "Log in"}</button>
      </form>
      <div className="mt-5 space-y-4">
        <Divider />
        <Suspense fallback={null}><GoogleButton /></Suspense>
      </div>
    </AuthShell>
  );
}

export function SignupForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [fields, setFields] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = signupSchema.safeParse(fields);
    if (!parsed.success) return setErrors(zodFields(parsed.error));
    setErrors({});
    setBusy(true);
    try {
      await api("/api/auth/signup", { method: "POST", body: parsed.data });
      router.replace(params.get("next") === "/join" ? "/join" : "/teams");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Start a shared workspace or join your team."
      footer={
        <>
          Already have an account? <Link href={params.get("next") === "/join" ? "/login?next=/join" : "/login"} className="font-medium text-accent hover:underline dark:text-accent">Log in</Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {formError && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger dark:bg-danger/15 dark:text-danger">{formError}</p>}
        <TextInput label="Name (optional)" autoComplete="name" value={fields.name} onChange={(e) => setFields({ ...fields, name: e.target.value })} error={errors.name} />
        <TextInput label="Email" type="email" autoComplete="email" value={fields.email} onChange={(e) => setFields({ ...fields, email: e.target.value })} error={errors.email} />
        <TextInput label="Password" type="password" autoComplete="new-password" value={fields.password} onChange={(e) => setFields({ ...fields, password: e.target.value })} error={errors.password} hint="At least 8 characters." />
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>{busy ? "Creating account…" : "Sign up"}</button>
      </form>
      <div className="mt-5 space-y-4">
        <Divider />
        <Suspense fallback={null}><GoogleButton /></Suspense>
      </div>
    </AuthShell>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setError(undefined);
    setBusy(true);
    try {
      const res = await api<{ message: string }>("/api/auth/forgot-password", { method: "POST", body: parsed.data });
      setDone(res.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="We'll email you a link to choose a new one."
      footer={<Link href="/login" className="font-medium text-accent hover:underline dark:text-accent">Back to log in</Link>}
    >
      {done ? (
        <p role="status" className="rounded-lg bg-accent-soft px-3 py-3 text-sm text-accent dark:bg-accent-soft dark:text-accent">{done}</p>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <TextInput label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} />
          <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>{busy ? "Sending…" : "Send reset link"}</button>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const parsed = resetPasswordSchema.safeParse({ token, password });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setError(undefined);
    setFormError(null);
    setBusy(true);
    try {
      await api("/api/auth/reset-password", { method: "POST", body: parsed.data });
      router.replace("/login?reset=1");
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Choose a new password"
      subtitle="Use at least 8 characters."
      footer={<Link href="/login" className="font-medium text-accent hover:underline dark:text-accent">Back to log in</Link>}
    >
      {!token ? (
        <p role="alert" className="text-sm text-danger dark:text-danger">This reset link is missing its token. Request a new one.</p>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          {formError && <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger dark:bg-danger/15 dark:text-danger">{formError}</p>}
          <TextInput label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error} />
          <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>{busy ? "Saving…" : "Update password"}</button>
        </form>
      )}
    </AuthShell>
  );
}
