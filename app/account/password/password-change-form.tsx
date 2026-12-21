"use client";

import { useActionState } from "react";
import { changePassword, type PasswordState } from "./change-password";

const initialState: PasswordState = {};

export default function PasswordChangeForm() {
  const [state, formAction, pending] = useActionState(changePassword, initialState);
  return (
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
        {pending ? "Please wait…" : "Change password"}
      </button>
    </form>
  );
}
