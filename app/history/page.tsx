import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedContext } from "@/lib/supabase/auth";
import { formatUtcDateTime } from "@/lib/date-format";

type SnapshotRecord = {
  id: string;
  session_id: string;
  file_path: string;
  drawings: unknown;
};

export default async function HistoryPage() {
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) redirect("/login");

  const { data: sessions, error: sessionsError } = await supabase
    .from("sessions")
    .select("id, code, status, notes, created_at")
    .order("created_at", { ascending: false });

  if (sessionsError) {
    throw new Error("Could not load session history.", { cause: sessionsError });
  }

  const sessionIds = (sessions ?? []).map((session) => session.id);
  const [{ data: snapshots, error: snapshotsError }, { data: auditEntries, error: auditError }] =
    await Promise.all([
      sessionIds.length
        ? supabase
            .from("snapshots")
            .select("id, session_id, file_path, drawings")
            .in("session_id", sessionIds)
            .order("created_at", { ascending: true })
        : Promise.resolve({ data: [], error: null }),
      sessionIds.length
        ? supabase
            .from("audit_log")
            .select("session_id")
            .in("session_id", sessionIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

  if (snapshotsError) {
    throw new Error("Could not load session photos.", { cause: snapshotsError });
  }
  if (auditError) {
    throw new Error("Could not load session access history.", { cause: auditError });
  }

  const snapshotRecords = (snapshots ?? []) as SnapshotRecord[];
  const snapshotPaths = snapshotRecords.map((snapshot) => snapshot.file_path);
  const signedUrlsResult = snapshotPaths.length
    ? await supabase.storage
        .from("helphub-session-photos")
        .createSignedUrls(snapshotPaths, 3600)
    : { data: [], error: null };

  if (signedUrlsResult.error) {
    throw new Error("Could not create photo links.", { cause: signedUrlsResult.error });
  }

  const urlByPath = new Map(
    snapshotRecords.map((snapshot, index) => [
      snapshot.file_path,
      signedUrlsResult.data?.[index]?.signedUrl ?? "",
    ]),
  );

  return (
    <main className="history-page">
      <header className="history-header">
        <Link className="brand" href="/">
          <span className="brand-mark" aria-hidden="true">+</span>
          <span className="brand-name">help<span>hub</span></span>
        </Link>
        <Link className="history-back-link" href="/">Back to workspace</Link>
      </header>

      <section className="history-content">
        <div className="history-title">
          <div>
            <span className="section-eyebrow">PRIVATE SESSION RECORDS</span>
            <h1>Session history</h1>
            <p>Photos, drawings, notes, and access records for sessions you can access.</p>
          </div>
        </div>

        {(sessions ?? []).length === 0 ? (
          <div className="history-empty">
            <strong>No session history yet</strong>
            <p>Sessions you create or join will appear here.</p>
          </div>
        ) : (
          <div className="history-list">
            {(sessions ?? []).map((session) => {
              const sessionSnapshots = snapshotRecords.filter(
                (snapshot) => snapshot.session_id === session.id,
              );
              const drawingCount = sessionSnapshots.filter(
                (snapshot) => Array.isArray(snapshot.drawings) && snapshot.drawings.length > 0,
              ).length;
              const openCount = (auditEntries ?? []).filter(
                (entry) => entry.session_id === session.id,
              ).length;

              return (
                <article className="history-card" key={session.id}>
                  <div className="history-card-heading">
                    <div>
                      <span className={`session-status status-${session.status}`}>{session.status}</span>
                      <h2>Session {session.code}</h2>
                      <time dateTime={session.created_at}>{formatUtcDateTime(session.created_at)}</time>
                    </div>
                    <Link href={`/sessions/${session.id}`}>Open session</Link>
                  </div>

                  <dl className="history-stats">
                    <div><dt>Photos</dt><dd>{sessionSnapshots.length}</dd></div>
                    <div><dt>Photos with drawings</dt><dd>{drawingCount}</dd></div>
                    <div><dt>Recorded openings</dt><dd>{openCount}</dd></div>
                  </dl>

                  <div className="history-notes">
                    <strong>Notes</strong>
                    <p>{session.notes?.trim() || "No notes recorded."}</p>
                  </div>

                  {sessionSnapshots.length > 0 && (
                    <div className="history-thumbnails" aria-label={`Photos from session ${session.code}`}>
                      {sessionSnapshots.map((snapshot) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={snapshot.id}
                          src={urlByPath.get(snapshot.file_path) || ""}
                          alt={`Photo from session ${session.code}`}
                        />
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
