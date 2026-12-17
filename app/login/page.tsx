import Link from "next/link";
import LoginForm from "./login-form";

export default function LoginPage() {
  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="brand auth-brand" href="/">
          <span className="brand-mark" aria-hidden="true">+</span>
          <span className="brand-name">help<span>hub</span></span>
        </Link>
        <span className="section-eyebrow">TRAINING WORKSPACE</span>
        <h1>Welcome to HelpHub</h1>
        <p className="auth-intro">
          Sign in to start or join a teleguidance session.
        </p>
        <LoginForm />
        <p className="auth-safety">
          Use only mannequins and made-up data. Do not use with real patients.
        </p>
      </section>
    </main>
  );
}
