import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { closeGuidanceSession } from "@/app/session-actions";
import { getAuthenticatedContext } from "@/lib/supabase/auth";

export default function SessionPage({
  params,
}: PageProps<"/sessions/[id]">) {
  return (
    <Suspense fallback={<main className="page-loading">Opening secure session…</main>}>
      <SessionDetails params={params} />
    </Suspense>
  );
}

async function SessionDetails({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }

  const { supabase, user } = await getAuthenticatedContext();
  if (!user) redirect("/login");

  const { data: session, error } = await supabase
    .from("sessions")
    .select("id, code, status, consent_at, created_at, notes")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error("Could not load this guidance session.", { cause: error });
  }
  if (!session) notFound();

  const { error: auditError } = await supabase.rpc("record_session_open", {
    p_session_id: id,
  });
  if (auditError) {
    throw new Error("Could not record this session access.", { cause: auditError });
  }

  return (
    <main className="session-page">
      <header className="session-page-header">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">+</span>
          <span className="brand-name">help<span>hub</span></span>
        </Link>
        <Link className="session-back-link" href="/">Back to workspace</Link>
      </header>
      <section className="session-room">
        <span className="section-eyebrow">PRIVATE GUIDANCE SESSION</span>
        <div className="room-title-row">
          <div>
            <h1>Session {session.code}</h1>
            <p>Only the clinician and assigned specialist can access this session.</p>
          </div>
          <span className={`session-status status-${session.status}`}>{session.status}</span>
        </div>
        <div className="room-details">
          <div><span>Created</span><strong>{new Date(session.created_at).toLocaleString()}</strong></div>
          <div><span>Consent recorded</span><strong>{new Date(session.consent_at).toLocaleString()}</strong></div>
        </div>
        <div className="room-placeholder">
          <div className="empty-icon" aria-hidden="true">+</div>
          <h2>Session workspace</h2>
          <p>Photo sharing, drawing, chat, and live video are not connected yet. Do not share real patient information.</p>
        </div>
        {session.status !== "closed" && (
          <form action={closeGuidanceSession} className="close-session-form">
            <input type="hidden" name="session_id" value={session.id} />
            <button type="submit" className="close-session-button">Close session</button>
          </form>
        )}
      </section>
    </main>
  );
}
