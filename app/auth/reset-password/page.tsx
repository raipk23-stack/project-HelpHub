"use client";

import { useActionState, useEffect } from "react";
import { createClient } from "@/lib/supabase/browser";
import { updatePassword, type PasswordState } from "./update-password";

const initialState: PasswordState = {};

export default function ResetPasswordPage() {
  const [state, formAction, pending] = useActionState(updatePassword, initialState);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    if (!code) return;
    void createClient().auth.exchangeCodeForSession(code).then(({ error }) => {
      if (error) window.history.replaceState({}, "", "/login?reset=failed");
    });
  }, []);

  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>Set a new password</h1>
        <form className="auth-form" action={formAction}>
          <label>
            <span>New password</span>
            <input type="password" name="password" minLength={8} autoComplete="new-password" required />
          </label>
          <label>
            <span>Confirm new password</span>
            <input type="password" name="confirm_password" minLength={8} autoComplete="new-password" required />
          </label>
          {state.error && <p className="auth-message error-message" role="alert">{state.error}</p>}
          {state.notice && <p className="auth-message success-message" role="status">{state.notice}</p>}
          <button className="auth-submit" type="submit" disabled={pending}>
            {pending ? "Please wait…" : "Update password"}
          </button>
        </form>
      </section>
    </main>
  );
}
