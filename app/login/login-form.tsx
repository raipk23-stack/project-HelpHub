"use client";

import { useActionState, useState } from "react";
import { authenticate, requestPasswordReset, type AuthActionState } from "./actions";

const initialState: AuthActionState = {};

export default function LoginForm({ role }: { role: "clinician" | "specialist" }) {
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [state, formAction, pending] = useActionState(authenticate, initialState);
  const [resetState, resetAction, resetPending] = useActionState(requestPasswordReset, initialState);

  if (mode === "forgot") {
    return (
      <form className="auth-form" action={resetAction}>
        <label>
          <span>Email address</span>
          <input type="email" name="email" autoComplete="email" required />
        </label>
        {resetState.error && <p className="auth-message error-message" role="alert">{resetState.error}</p>}
        {resetState.notice && <p className="auth-message success-message" role="status">{resetState.notice}</p>}
        <button className="auth-submit" type="submit" disabled={resetPending}>
          {resetPending ? "Please wait…" : "Send reset link"}
        </button>
        <button className="auth-text-button" type="button" onClick={() => setMode("signin")}>
          Back to sign in
        </button>
      </form>
    );
  }

  return (
    <form className="auth-form" action={formAction}>
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="expected_role" value={role} />
      {mode === "signup" && role === "clinician" && (
        <label>
          <span>Your name</span>
          <input
            type="text"
            name="full_name"
            autoComplete="name"
            maxLength={100}
            required
          />
        </label>
      )}
      <label>
        <span>Email address</span>
        <input
          type="email"
          name="email"
          autoComplete="email"
          required
        />
      </label>
      <label>
        <span>Password</span>
        <input
          type="password"
          name="password"
          autoComplete={mode === "signin" ? "current-password" : "new-password"}
          minLength={8}
          required
        />
      </label>

      {state.error && <p className="auth-message error-message" role="alert">{state.error}</p>}
      {state.notice && <p className="auth-message success-message" role="status">{state.notice}</p>}

      <button className="auth-submit" type="submit" disabled={pending}>
        {pending
          ? "Please wait…"
          : mode === "signin"
            ? `Sign in as ${role}`
            : "Create clinician account"}
      </button>

      {role === "clinician" ? (
        <p className="auth-toggle">
          {mode === "signin" ? "New to HelpHub?" : "Already have an account?"}{" "}
          <button
            type="button"
            onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
          >
            {mode === "signin" ? "Create a clinician account" : "Sign in"}
          </button>
        </p>
      ) : (
        <p className="auth-footnote">
          Specialist accounts are assigned by a project administrator.
        </p>
      )}
      {mode === "signup" && role === "clinician" && (
        <p className="auth-footnote">
          New accounts start as clinicians.
        </p>
      )}
      {mode === "signin" && (
        <button className="auth-text-button" type="button" onClick={() => setMode("forgot")}>
          Forgot password?
        </button>
      )}
    </form>
  );
}
