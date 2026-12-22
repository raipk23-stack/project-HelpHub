import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/supabase/auth";

export async function POST(request: NextRequest) {
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { sessionId } = await request.json() as { sessionId?: string };
  if (!sessionId) {
    return NextResponse.json({ error: "Session ID is required" }, { status: 400 });
  }

  const { data: session, error: sessionError } = await supabase
    .from("sessions")
    .select("clinician_id, specialist_id")
    .eq("id", sessionId)
    .maybeSingle();

  if (sessionError) {
    return NextResponse.json({ error: "Could not verify session access" }, { status: 500 });
  }
  if (!session || (session.clinician_id !== user.id && session.specialist_id !== user.id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const keyId = process.env.CLOUDFLARE_TURN_KEY_ID;
  const apiToken = process.env.CLOUDFLARE_TURN_API_TOKEN;
  if (!keyId || !apiToken) {
    return NextResponse.json({ error: "Cloudflare TURN is not configured" }, { status: 503 });
  }

  const response = await fetch(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ttl: 86400 }),
      cache: "no-store",
    },
  );

  if (!response.ok) {
    return NextResponse.json({ error: "Could not create TURN credentials" }, { status: 502 });
  }

  const payload = await response.json() as {
    iceServers?: RTCIceServer | RTCIceServer[];
  };
  const iceServers = payload.iceServers
    ? (Array.isArray(payload.iceServers) ? payload.iceServers : [payload.iceServers])
    : [];

  return NextResponse.json({ iceServers });
}
