"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

type LiveVideoProps = {
  sessionId: string;
  clinicianId: string | null;
  specialistId: string | null;
};

type SignalPayload = {
  type: "offer" | "answer" | "ice" | "hangup";
  sender: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
};

export default function LiveVideo({ sessionId, clinicianId, specialistId }: LiveVideoProps) {
  const supabase = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [status, setStatus] = useState("Video ready");
  const [calling, setCalling] = useState(false);
  const userIdRef = useRef<string | null>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>([{ urls: "stun:stun.l.google.com:19302" }]);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteDescriptionSetRef = useRef(false);

  const sendSignal = useCallback((payload: Omit<SignalPayload, "sender">) => {
    if (!userIdRef.current) return;
    void channelRef.current?.send({
      type: "broadcast",
      event: "video",
      payload: { ...payload, sender: userIdRef.current },
    });
  }, []);

  const closePeer = useCallback(() => {
    peerRef.current?.close();
    peerRef.current = null;
    remoteDescriptionSetRef.current = false;
    pendingCandidatesRef.current = [];
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
  }, []);

  const createPeer = useCallback(() => {
    if (peerRef.current) return peerRef.current;

    const peer = new RTCPeerConnection({ iceServers: iceServersRef.current });
    peerRef.current = peer;
    peer.onicecandidate = ({ candidate }) => {
      if (candidate) sendSignal({ type: "ice", candidate: candidate.toJSON() });
    };
    peer.ontrack = ({ streams }) => {
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = streams[0] ?? null;
    };
    peer.onconnectionstatechange = () => setStatus(`Connection: ${peer.connectionState}`);
    return peer;
  }, [sendSignal]);

  const addPendingCandidates = useCallback(async (peer: RTCPeerConnection) => {
    for (const candidate of pendingCandidatesRef.current) {
      await peer.addIceCandidate(candidate);
    }
    pendingCandidatesRef.current = [];
  }, []);

  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (active) {
        userIdRef.current = data.user?.id ?? null;
        setUserId(data.user?.id ?? null);
      }
    });

    void fetch("/api/turn-credentials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sessionId }),
    }).then(async (response) => {
      if (!response.ok) return;
      const data = await response.json() as { iceServers?: RTCIceServer[] };
      if (active && data.iceServers?.length) {
        iceServersRef.current = [{ urls: "stun:stun.l.google.com:19302" }, ...data.iceServers];
      }
    }).catch(() => {
      if (active) setStatus("Using STUN; TURN unavailable");
    });

    const channel = supabase
      .channel(`session-video:${sessionId}`, { config: { private: true } })
      .on("broadcast", { event: "video" }, async ({ payload }) => {
        const signal = payload as SignalPayload;
        if (!signal.sender || signal.sender === userIdRef.current) return;

        if (signal.type === "hangup") {
          closePeer();
          setCalling(false);
          setStatus("Call ended");
          return;
        }

        const peer = createPeer();
        if (signal.type === "offer" && signal.sdp) {
          await peer.setRemoteDescription(signal.sdp);
          remoteDescriptionSetRef.current = true;
          await addPendingCandidates(peer);
          const answer = await peer.createAnswer();
          await peer.setLocalDescription(answer);
          sendSignal({ type: "answer", sdp: answer });
        } else if (signal.type === "answer" && signal.sdp) {
          await peer.setRemoteDescription(signal.sdp);
          remoteDescriptionSetRef.current = true;
          await addPendingCandidates(peer);
        } else if (signal.type === "ice" && signal.candidate) {
          if (remoteDescriptionSetRef.current) await peer.addIceCandidate(signal.candidate);
          else pendingCandidatesRef.current.push(signal.candidate);
        }
      })
      .subscribe();
    channelRef.current = channel;

    return () => {
      active = false;
      channelRef.current = null;
      supabase.removeChannel(channel);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      closePeer();
    };
  }, [sessionId, supabase, createPeer, sendSignal, closePeer, addPendingCandidates]);

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("Camera access is not supported in this browser");
      return;
    }

    try {
      setStatus("Requesting camera...");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: true,
      });
      streamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      const peer = createPeer();
      stream.getTracks().forEach((track) => peer.addTrack(track, stream));
      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      sendSignal({ type: "offer", sdp: offer });
      setCalling(true);
      setStatus("Waiting for the specialist...");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not start camera");
    }
  }

  function endCall() {
    sendSignal({ type: "hangup" });
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    closePeer();
    setCalling(false);
    setStatus("Call ended");
  }

  const isClinician = userId === clinicianId;
  const isMember = userId === clinicianId || userId === specialistId;

  return (
    <section className="workspace-panel live-video-panel">
      <h2>Live video</h2>
      <div className="live-video-grid">
        <video ref={localVideoRef} autoPlay muted playsInline />
        <video ref={remoteVideoRef} autoPlay playsInline />
      </div>
      <p className="live-video-status" role="status">{status}</p>
      {isMember && isClinician && !calling && (
        <button type="button" className="live-video-button" onClick={() => void startCamera()}>
          Start camera
        </button>
      )}
      {isMember && calling && (
        <button type="button" className="live-video-button live-video-button-end" onClick={endCall}>
          End call
        </button>
      )}
    </section>
  );
}
