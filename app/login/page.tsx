import Link from "next/link";
import { Suspense } from "react";
import LoginForm from "./login-form";

type Role = "clinician" | "specialist";

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<main className="page-loading">Loading login…</main>}>
      <RoleLoginPage searchParams={searchParams} />
    </Suspense>
  );
}

async function RoleLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string | string[] }>;
}) {
  const params = await searchParams;
  const roleParam = Array.isArray(params.role) ? params.role[0] : params.role;
  const role: Role | null =
    roleParam === "clinician" || roleParam === "specialist" ? roleParam : null;

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="brand auth-brand" href="/">
          <span className="brand-mark" aria-hidden="true">+</span>
          <span className="brand-name">help<span>hub</span></span>
        </Link>
        <span className="section-eyebrow">TRAINING WORKSPACE</span>
        {role ? (
          <>
            <h1>{role === "clinician" ? "Clinician login" : "Specialist login"}</h1>
            <p className="auth-intro">
              {role === "clinician"
                ? "Sign in or create a clinician account."
                : "Sign in with your assigned specialist account."}
            </p>
            <LoginForm role={role} />
            <Link className="auth-back-link" href="/login">Choose a different login</Link>
          </>
        ) : (
          <>
            <h1>Choose login</h1>
            <p className="auth-intro">Select the account portal you want to use.</p>
            <div className="login-role-grid">
              <Link className="login-role-card" href="/login?role=clinician">
                <strong>Clinician</strong>
                <span>Start sessions and upload photos</span>
              </Link>
              <Link className="login-role-card" href="/login?role=specialist">
                <strong>Specialist</strong>
                <span>Join sessions and provide guidance</span>
              </Link>
            </div>
          </>
        )}
        <p className="auth-safety">
          Use only mannequins and made-up data. Do not use with real patients.
        </p>
      </section>
    </main>
  );
}
