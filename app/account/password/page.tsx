import Link from "next/link";
import PasswordChangeForm from "./password-change-form";

export default function ChangePasswordPage() {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <h1>Change password</h1>
        <PasswordChangeForm />
        <Link className="auth-back-link" href="/">Back to workspace</Link>
      </section>
    </main>
  );
}
