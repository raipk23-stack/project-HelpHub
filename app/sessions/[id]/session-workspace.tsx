"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

type Snapshot = {
  id: string;
  file_path: string;
  created_at: string;
  url: string;
};

type Message = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

export default function SessionWorkspace({
  sessionId,
  sessionStatus,
  initialSnapshots,
  initialMessages,
}: {
  sessionId: string;
  sessionStatus: string;
  initialSnapshots: Snapshot[];
  initialMessages: Message[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [snapshots, setSnapshots] = useState(initialSnapshots);
  const [messages, setMessages] = useState(initialMessages);
  const [userId, setUserId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const active = sessionStatus === "active";

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));

    const channel = supabase
      .channel(`session-${sessionId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter: `session_id=eq.${sessionId}` },
        (payload) => {
          const inserted = payload.new as Message;
          setMessages((current) =>
            current.some((item) => item.id === inserted.id)
              ? current
              : [...current, inserted],
          );
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "snapshots", filter: `session_id=eq.${sessionId}` },
        async (payload) => {
          const inserted = payload.new as Omit<Snapshot, "url">;
          const { data } = await supabase.storage
            .from("helphub-session-photos")
            .createSignedUrl(inserted.file_path, 3600);
          if (data?.signedUrl) {
            setSnapshots((current) =>
              current.some((item) => item.id === inserted.id)
                ? current
                : [...current, { ...inserted, url: data.signedUrl }],
            );
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [sessionId, supabase]);

  async function uploadPhoto(file: File) {
    setError("");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setError("Choose a JPEG, PNG, or WebP photo.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError("The photo must be 10 MB or smaller.");
      return;
    }

    setUploading(true);
    const extension = file.name.split(".").pop()?.toLowerCase() || file.type.split("/")[1];
    const filePath = `${sessionId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("helphub-session-photos")
      .upload(filePath, file, { contentType: file.type, upsert: false });

    if (uploadError) {
      setError(uploadError.message);
      setUploading(false);
      return;
    }

    const { error: insertError } = await supabase.from("snapshots").insert({
      session_id: sessionId,
      file_path: filePath,
      drawings: [],
    });
    if (insertError) {
      await supabase.storage.from("helphub-session-photos").remove([filePath]);
      setError(insertError.message);
    }
    setUploading(false);
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    setError("");
    const body = message.trim();
    if (!body) return;
    if (!userId) {
      setError("Could not verify your account.");
      return;
    }

    const { error: sendError } = await supabase.from("messages").insert({
      session_id: sessionId,
      sender_id: userId,
      body,
    });
    if (sendError) {
      setError(sendError.message);
      return;
    }
    setMessage("");
  }

  return (
    <div className="session-workspace">
      {error && <p className="workspace-error" role="alert">{error}</p>}
      <div className="workspace-grid">
        <section className="workspace-panel">
          <h2>Photos</h2>
          {active && (
            <label className="photo-upload">
              <span>{uploading ? "Uploading…" : "Take or choose photo"}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadPhoto(file);
                  event.currentTarget.value = "";
                }}
              />
            </label>
          )}
          <div className="snapshot-grid">
            {snapshots.map((snapshot) => (
              // Signed URLs are intentionally short-lived.
              // eslint-disable-next-line @next/next/no-img-element
              <img key={snapshot.id} src={snapshot.url} alt="Session photo" />
            ))}
            {snapshots.length === 0 && <p className="workspace-empty">No photos yet.</p>}
          </div>
        </section>

        <section className="workspace-panel chat-panel">
          <h2>Chat</h2>
          <div className="chat-messages" aria-live="polite">
            {messages.map((item) => (
              <div
                key={item.id}
                className={`chat-message ${item.sender_id === userId ? "chat-message-own" : ""}`}
              >
                <p>{item.body}</p>
                <time>{new Date(item.created_at).toLocaleTimeString()}</time>
              </div>
            ))}
            {messages.length === 0 && <p className="workspace-empty">No messages yet.</p>}
          </div>
          {active ? (
            <form className="chat-form" onSubmit={sendMessage}>
              <input
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                maxLength={4000}
                placeholder="Message session"
                aria-label="Message"
              />
              <button type="submit" disabled={!message.trim()}>Send</button>
            </form>
          ) : (
            <p className="workspace-empty">Chat is available while the session is active.</p>
          )}
        </section>
      </div>
    </div>
  );
}
