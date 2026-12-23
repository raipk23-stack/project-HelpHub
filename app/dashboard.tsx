"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import {
  createGuidanceSession,
  joinGuidanceSession,
  signOut,
} from "./session-actions";

type DashboardSession = {
  id: string;
  code: string;
  status: "waiting" | "active" | "closed";
  created_at: string;
};

type DashboardProps = {
  displayName: string;
  role: "clinician" | "specialist";
  recentSessions: DashboardSession[];
};

type IconName =
  | "home"
  | "sessions"
  | "guide"
  | "shield"
  | "plus"
  | "arrow"
  | "link"
  | "close"
  | "check"
  | "clock"
  | "spark";

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const paths: Record<IconName, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    sessions: <><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M8 9h8M8 13h5" /></>,
    guide: <><path d="M12 3 4 7v5c0 5 3.4 8 8 9 4.6-1 8-4 8-9V7l-8-4Z" /><path d="m9 12 2 2 4-4" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    link: <><path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1" /><path d="M14 11a5 5 0 0 0-7.1 0l-2 2A5 5 0 0 0 12 20.1l1.1-1.1" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" /><path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1L19 14Z" /></>,
  };

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

export default function Dashboard({ displayName, role, recentSessions }: DashboardProps) {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState("");
  const [notice, setNotice] = useState("");
  const [showConsent, setShowConsent] = useState(false);
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [isPending, startTransition] = useTransition();

  function joinSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^[A-Z0-9]{6}$/.test(joinCode)) {
      setNotice("Enter the 6-character session code to continue.");
      return;
    }

    startTransition(async () => {
      const result = await joinGuidanceSession(joinCode);
      if (!result.ok) {
        setNotice(result.message);
        return;
      }

      router.push(`/sessions/${result.sessionId}`);
    });
  }

  function confirmConsent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!consentConfirmed) return;

    startTransition(async () => {
      const result = await createGuidanceSession(consentConfirmed);
      if (!result.ok) {
        setNotice(result.message);
        return;
      }

      setShowConsent(false);
      setConsentConfirmed(false);
      setNotice(`Session created. Share this code with your specialist: ${result.code}`);
      router.refresh();
    });
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="HelpHub home">
          <span className="brand-mark"><Icon name="plus" size={21} /></span>
          <span className="brand-name">help<span>hub</span></span>
        </a>

        <div className="workspace-label">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          <a className="nav-item active" href="#home"><Icon name="home" size={18} />Home</a>
          <a className="nav-item" href="#sessions"><Icon name="sessions" size={18} />Sessions</a>
          <Link className="nav-item" href="/history"><Icon name="clock" size={18} />History</Link>
          <a className="nav-item" href="#how-it-works"><Icon name="guide" size={18} />How it works</a>
        </nav>

        <div className="sidebar-bottom">
          <div className="training-card">
            <span className="training-icon"><Icon name="shield" size={17} /></span>
            <strong>Training space</strong>
            <p>Use mannequins and made-up data only.</p>
            <span className="training-status"><span /> Prototype environment</span>
          </div>
          <div className="sidebar-user">
            <div className="avatar">{displayName.slice(0, 1).toUpperCase()}</div>
            <div className="user-copy"><strong>{displayName}</strong><span>{role}</span></div>
            <Link className="change-password-link" href="/account/password">Change password</Link>
            <form action={signOut}>
              <button className="sign-out-button" type="submit">Sign out</button>
            </form>
          </div>
        </div>
      </aside>

      <main className="main-content" id="home">
        <header className="topbar">
          <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>Overview</strong></div>
          <div className="topbar-right">
            <span className="prototype-pill"><span />Prototype</span>
            <div className="role-switch" aria-label={`Current role: ${role}`}>
              <span className="role-avatar">{role === "clinician" ? "C" : "S"}</span>
              <span>{role === "clinician" ? "Clinician" : "Specialist"}</span>
            </div>
          </div>
        </header>

        <div className="content-wrap">
          <section className="welcome-section">
            <div className="welcome-copy">
              <div className="eyebrow"><span className="eyebrow-line" />REMOTE TELEGUIDANCE</div>
              <h1>A second set of<br className="desktop-break" /> eyes, right when you need them.</h1>
              <p>Connect with a specialist who can see what you see, and guide you through the next step.</p>
            </div>
            <div className="hero-art" aria-hidden="true">
              <div className="hero-orbit orbit-one" />
              <div className="hero-orbit orbit-two" />
              <div className="hero-center"><Icon name="plus" size={31} /></div>
              <div className="orbit-dot dot-one" />
              <div className="orbit-dot dot-two" />
              <div className="orbit-dot dot-three" />
            </div>
          </section>

          <section className="actions-grid" aria-label="Start or join a session">
            <article className="start-card">
              <div className="card-icon light-icon"><Icon name="plus" size={21} /></div>
              <div className="card-copy">
                <span className="card-kicker">NEED GUIDANCE?</span>
                <h2>Start a new session</h2>
                <p>Open a private session and invite a specialist to join you.</p>
              </div>
              <button
                className="primary-button"
                type="button"
                disabled={role !== "clinician" || isPending}
                onClick={() => {
                  setNotice("");
                  setShowConsent(true);
                }}
              >
                {isPending ? "Please wait…" : "Start a session"} <Icon name="arrow" size={17} />
              </button>
              <div className="start-card-footer"><Icon name="shield" size={15} /> Consent is confirmed before sharing</div>
            </article>

            <article className="join-card">
              <div className="card-icon join-icon"><Icon name="link" size={20} /></div>
              <div className="card-copy">
                <span className="card-kicker">HAVE A SESSION CODE?</span>
                <h2>Join a session</h2>
                <p>Enter the 6-character code shared by the clinician.</p>
              </div>
              <form className="join-form" onSubmit={joinSession}>
                <label className="visually-hidden" htmlFor="session-code">Session code</label>
                <input
                  id="session-code"
                  name="session-code"
                  autoComplete="off"
                  maxLength={6}
                  placeholder="e.g. A4D20B"
                  value={joinCode}
                  onChange={(event) => {
                    setJoinCode(event.target.value.toUpperCase().replace(/[^A-F0-9]/g, ""));
                    setNotice("");
                  }}
                  aria-describedby={notice ? "action-notice" : undefined}
                />
                <button className="join-button" type="submit" aria-label="Join session" disabled={isPending}>
                  <Icon name="arrow" size={18} />
                </button>
              </form>
              <div className="join-card-footer"><Icon name="clock" size={15} /> Codes are for one session only</div>
            </article>
          </section>
          {notice && <p className="inline-notice" id="action-notice" role="status">{notice}</p>}

          <section className="bottom-grid">
            <article className="sessions-panel" id="sessions">
              <div className="panel-heading">
                <div><span className="section-eyebrow">YOUR WORKSPACE</span><h2>Recent sessions</h2></div>
                <Link className="coming-soon" href="/history">View history</Link>
              </div>
              {recentSessions.length > 0 ? (
                <ul className="recent-session-list">
                  {recentSessions.map((session) => (
                    <li key={session.id}>
                      <Link href={`/sessions/${session.id}`} prefetch={false}>
                        <span className="session-code">{session.code}</span>
                        <span className={`session-status status-${session.status}`}>{session.status}</span>
                        <time dateTime={session.created_at}>{session.created_at.slice(0, 10)}</time>
                        <Icon name="arrow" size={15} />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="empty-state">
                  <div className="empty-icon"><Icon name="sessions" size={22} /></div>
                  <div><strong>Your sessions will show up here</strong><p>Once you start or join a session, you can revisit it here.</p></div>
                </div>
              )}
            </article>

            <article className="steps-panel" id="how-it-works">
              <div className="panel-heading">
                <div><span className="section-eyebrow">SIMPLE & SECURE</span><h2>How it works</h2></div>
                <span className="spark-icon"><Icon name="spark" size={18} /></span>
              </div>
              <ol className="steps-list">
                <li><span className="step-number">01</span><span>Confirm consent before sharing</span></li>
                <li><span className="step-number">02</span><span>Invite a specialist with a short code</span></li>
                <li><span className="step-number">03</span><span>Get real-time visual guidance</span></li>
              </ol>
            </article>
          </section>

          <footer className="safety-footer">
            <span className="footer-shield"><Icon name="shield" size={16} /></span>
            <p><strong>Prototype only.</strong> Use mannequins and made-up patient data while building. Do not use with real patients.</p>
            <a href="#how-it-works">Privacy & safety <Icon name="arrow" size={14} /></a>
          </footer>
        </div>
      </main>

      {showConsent && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setShowConsent(false);
        }}>
          <section className="consent-modal" role="dialog" aria-modal="true" aria-labelledby="consent-title">
            <button className="modal-close" type="button" aria-label="Close dialog" onClick={() => setShowConsent(false)}><Icon name="close" size={19} /></button>
            <span className="modal-icon"><Icon name="shield" size={23} /></span>
            <span className="section-eyebrow">BEFORE YOU BEGIN</span>
            <h2 id="consent-title">Confirm consent</h2>
            <p>Consent is recorded with the session before any photo or video is shared. Never include a patient name in a session code or file name.</p>
            <form onSubmit={confirmConsent}>
              <label className="consent-check">
                <input type="checkbox" checked={consentConfirmed} onChange={(event) => setConsentConfirmed(event.target.checked)} />
                <span className="custom-check"><Icon name="check" size={14} /></span>
                <span>I have confirmed consent for this guidance session.</span>
              </label>
              <div className="modal-warning">Only use mannequins and made-up data during this project.</div>
              {notice && <p className="modal-action-notice" role="alert">{notice}</p>}
              <button className="primary-button modal-submit" type="submit" disabled={!consentConfirmed || isPending}>
                {isPending ? "Creating…" : "Continue"} <Icon name="arrow" size={17} />
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
