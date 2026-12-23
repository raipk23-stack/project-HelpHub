import { Suspense } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { closeGuidanceSession } from "@/app/session-actions";
import { getAuthenticatedContext } from "@/lib/supabase/auth";
import { formatUtcDateTime } from "@/lib/date-format";
import SessionWorkspace from "./session-workspace";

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
  await connection();
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }

  const { supabase, user } = await getAuthenticatedContext();
  if (!user) redirect("/login");

  const { data: session, error } = await supabase
    .from("sessions")
    .select("id, code, status, consent_at, created_at, notes, clinician_id, specialist_id")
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

  const [{ data: snapshots, error: snapshotsError }, { data: messages, error: messagesError }] =
    await Promise.all([
      supabase
        .from("snapshots")
        .select("id, file_path, drawings, created_at")
        .eq("session_id", id)
        .order("created_at", { ascending: true }),
      supabase
        .from("messages")
        .select("id, sender_id, body, created_at")
        .eq("session_id", id)
        .order("created_at", { ascending: true }),
    ]);

  if (snapshotsError) {
    throw new Error("Could not load session photos.", { cause: snapshotsError });
  }
  if (messagesError) {
    throw new Error("Could not load session messages.", { cause: messagesError });
  }

  const snapshotPaths = snapshots?.map((snapshot) => snapshot.file_path) ?? [];
  const signedUrlsResult =
    snapshotPaths.length > 0
      ? await supabase.storage
          .from("helphub-session-photos")
          .createSignedUrls(snapshotPaths, 3600)
      : { data: [], error: null };
  const { data: signedUrls, error: signedUrlsError } = signedUrlsResult;

  if (signedUrlsError) {
    throw new Error("Could not create photo links.", { cause: signedUrlsError });
  }

  const initialSnapshots = (snapshots ?? []).map((snapshot, index) => ({
    ...snapshot,
    url: signedUrls?.[index]?.signedUrl ?? "",
  }));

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
          <div><span>Created</span><strong>{formatUtcDateTime(session.created_at)}</strong></div>
          <div><span>Consent recorded</span><strong>{formatUtcDateTime(session.consent_at)}</strong></div>
        </div>
        <section className="session-notes" aria-labelledby="session-notes-title">
          <h2 id="session-notes-title">Session notes</h2>
          <p>{session.notes?.trim() || "No notes recorded."}</p>
        </section>
        <SessionWorkspace
          sessionId={session.id}
          sessionStatus={session.status}
          clinicianId={session.clinician_id}
          specialistId={session.specialist_id}
          initialSnapshots={initialSnapshots}
          initialMessages={messages ?? []}
        />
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
