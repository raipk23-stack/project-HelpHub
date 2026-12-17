"use client";

import { useActionState, useState } from "react";
import { authenticate, type AuthActionState } from "./actions";

const initialState: AuthActionState = {};

export default function LoginForm() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [state, formAction, pending] = useActionState(authenticate, initialState);

  return (
    <form className="auth-form" action={formAction}>
      <input type="hidden" name="mode" value={mode} />
      {mode === "signup" && (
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
            ? "Sign in"
            : "Create clinician account"}
      </button>

      <p className="auth-toggle">
        {mode === "signin" ? "New to HelpHub?" : "Already have an account?"}{" "}
        <button
          type="button"
          onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
        >
          {mode === "signin" ? "Create an account" : "Sign in"}
        </button>
      </p>
      {mode === "signup" && (
        <p className="auth-footnote">
          New accounts start as clinicians. A project admin must assign specialist access.
        </p>
      )}
    </form>
  );
}
