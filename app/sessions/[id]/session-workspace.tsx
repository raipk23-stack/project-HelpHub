"use client";

import { FormEvent, PointerEvent as ReactPointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { formatUtcTime } from "@/lib/date-format";
import LiveVideo from "./live-video";

type Point = { x: number; y: number };
type DrawingLine = { id: string; points: Point[] };

type Snapshot = {
  id: string;
  file_path: string;
  created_at: string;
  url: string;
  drawings: DrawingLine[];
};

type Message = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
};

function parseLines(value: unknown): DrawingLine[] {
  if (!Array.isArray(value)) return [];
  return value.filter((line): line is DrawingLine => {
    if (!line || typeof line !== "object") return false;
    const candidate = line as { id?: unknown; points?: unknown };
    return typeof candidate.id === "string" && Array.isArray(candidate.points);
  }).map((line) => {
    const candidate = line as { id: string; points: unknown[] };
    return {
      id: candidate.id,
      points: candidate.points.filter((point): point is Point => {
        if (!point || typeof point !== "object") return false;
        const candidatePoint = point as { x?: unknown; y?: unknown };
        return typeof candidatePoint.x === "number" && typeof candidatePoint.y === "number";
      }),
    };
  });
}

function PhotoCanvas({
  snapshot,
  active,
  onLineFinished,
  broadcastLine,
  liveLines,
}: {
  snapshot: Snapshot;
  active: boolean;
  onLineFinished: (line: DrawingLine) => void;
  broadcastLine: (line: DrawingLine) => void;
  liveLines: DrawingLine[];
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef<DrawingLine | null>(null);
  const [draft, setDraft] = useState<DrawingLine | null>(null);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const wrapper = wrapperRef.current;
    if (!canvas || !wrapper) return;
    const rect = wrapper.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);
    context.strokeStyle = "#ef4444";
    context.fillStyle = "#ef4444";
    context.lineWidth = 4;
    context.lineCap = "round";
    context.lineJoin = "round";

    const lines = [...snapshot.drawings, ...liveLines, ...(draft ? [draft] : [])];
    const uniqueLines = lines.filter((line, index) => lines.findIndex((item) => item.id === line.id) === index);
    uniqueLines.forEach((line) => {
      if (line.points.length === 1) {
        context.beginPath();
        context.arc(line.points[0].x * rect.width, line.points[0].y * rect.height, 4, 0, Math.PI * 2);
        context.fill();
        return;
      }
      if (line.points.length < 2) return;
      context.beginPath();
      line.points.forEach((point, index) => {
        const x = point.x * rect.width;
        const y = point.y * rect.height;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.stroke();
    });
  }, [draft, liveLines, snapshot.drawings]);

  useEffect(() => {
    redraw();
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    const observer = new ResizeObserver(redraw);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [redraw]);

  function pointFromEvent(event: ReactPointerEvent<HTMLCanvasElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }

  function startDrawing(event: ReactPointerEvent<HTMLCanvasElement>) {
    if (!active) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const line = { id: crypto.randomUUID(), points: [pointFromEvent(event)] };
    drawingRef.current = line;
    setDraft(line);
    broadcastLine(line);
  }

  function continueDrawing(event: ReactPointerEvent<HTMLCanvasElement>) {
    const current = drawingRef.current;
    if (!current) return;
    const point = pointFromEvent(event);
    const updated = { ...current, points: [...current.points, point] };
    drawingRef.current = updated;
    setDraft(updated);
    broadcastLine(updated);
  }

  function finishDrawing() {
    const current = drawingRef.current;
    drawingRef.current = null;
    setDraft(null);
    if (current) onLineFinished(current);
  }

  return (
    <div className="snapshot-photo" ref={wrapperRef}>
      {/* Signed URLs are intentionally short-lived. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={snapshot.url} alt="Session photo" onLoad={redraw} />
      <canvas
        ref={canvasRef}
        className="snapshot-drawing"
        onPointerDown={startDrawing}
        onPointerMove={continueDrawing}
        onPointerUp={finishDrawing}
        onPointerCancel={finishDrawing}
      />
    </div>
  );
}

export default function SessionWorkspace({
  sessionId,
  sessionStatus,
  clinicianId,
  specialistId,
  initialSnapshots,
  initialMessages,
}: {
  sessionId: string;
  sessionStatus: string;
  clinicianId: string | null;
  specialistId: string | null;
  initialSnapshots: (Omit<Snapshot, "drawings"> & { drawings: unknown })[];
  initialMessages: Message[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [snapshots, setSnapshots] = useState(() =>
    initialSnapshots.map((snapshot) => ({ ...snapshot, drawings: parseLines(snapshot.drawings) })),
  );
  const [messages, setMessages] = useState(initialMessages);
  const [userId, setUserId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [liveLines, setLiveLines] = useState<Record<string, DrawingLine[]>>({});
  const drawingChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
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
          const inserted = payload.new as Omit<Snapshot, "url" | "drawings"> & { drawings: unknown };
          const { data } = await supabase.storage
            .from("helphub-session-photos")
            .createSignedUrl(inserted.file_path, 3600);
          if (data?.signedUrl) {
            setSnapshots((current) =>
              current.some((item) => item.id === inserted.id)
                ? current
                : [...current, { ...inserted, drawings: parseLines(inserted.drawings), url: data.signedUrl }],
            );
          }
        },
      )
      .subscribe();

    const drawingChannel = supabase
      .channel(`session-drawing:${sessionId}`, { config: { private: true } })
      .on("broadcast", { event: "drawing" }, ({ payload }) => {
        const broadcast = payload as DrawingLine & { snapshotId?: string };
        if (!broadcast.snapshotId || !Array.isArray(broadcast.points)) return;
        const { snapshotId, ...line } = broadcast;
        setLiveLines((current) => {
          const lines = current[snapshotId] ?? [];
          const next = lines.some((item) => item.id === line.id)
            ? lines.map((item) => item.id === line.id ? line : item)
            : [...lines, line];
          return { ...current, [snapshotId]: next };
        });
      })
      .subscribe();
    drawingChannelRef.current = drawingChannel;

    return () => {
      drawingChannelRef.current = null;
      supabase.removeChannel(channel);
      supabase.removeChannel(drawingChannel);
    };
  }, [sessionId, supabase]);

  function broadcastLine(snapshotId: string, line: DrawingLine) {
    void drawingChannelRef.current?.send({
      type: "broadcast",
      event: "drawing",
      payload: { snapshotId, ...line },
    });
  }

  async function saveLine(snapshotId: string, line: DrawingLine) {
    const snapshot = snapshots.find((item) => item.id === snapshotId);
    if (!snapshot) return;
    const existing = snapshot.drawings.some((item) => item.id === line.id)
      ? snapshot.drawings
      : [...snapshot.drawings, line];
    setSnapshots((current) =>
      current.map((item) => item.id === snapshotId ? { ...item, drawings: existing } : item),
    );
    setLiveLines((current) => ({
      ...current,
      [snapshotId]: (current[snapshotId] ?? []).filter((item) => item.id !== line.id),
    }));
    const { error: updateError } = await supabase
      .from("snapshots")
      .update({ drawings: existing })
      .eq("id", snapshotId);
    if (updateError) setError(updateError.message);
  }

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
      <LiveVideo
        sessionId={sessionId}
        clinicianId={clinicianId}
        specialistId={specialistId}
      />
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
              <PhotoCanvas
                key={snapshot.id}
                snapshot={snapshot}
                active={active}
                liveLines={liveLines[snapshot.id] ?? []}
                broadcastLine={(line) => broadcastLine(snapshot.id, line)}
                onLineFinished={(line) => void saveLine(snapshot.id, line)}
              />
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
                <time>{formatUtcTime(item.created_at)}</time>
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
