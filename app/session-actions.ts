"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getAuthenticatedContext } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export type SessionActionResult =
  | { ok: true; sessionId: string; code?: string }
  | { ok: false; message: string };

export async function createGuidanceSession(
  consentConfirmed: boolean,
): Promise<SessionActionResult> {
  if (consentConfirmed !== true) {
    return { ok: false, message: "Confirm consent before creating a session." };
  }

  const { supabase, user } = await getAuthenticatedContext();
  if (!user) {
    return { ok: false, message: "Sign in before creating a session." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Supabase profile lookup failed:", profileError.message);
    return { ok: false, message: "Could not verify your account role." };
  }
  if (profile?.role !== "clinician") {
    return { ok: false, message: "Only clinician accounts can start sessions." };
  }

  const { data, error } = await supabase.rpc("create_guidance_session", {
    p_consent_confirmed: true,
  });

  if (error) {
    console.error("Supabase session creation failed:", error.message);
    return { ok: false, message: "Could not create the session. Please try again." };
  }

  const session = data?.[0];
  if (!session) {
    console.error("Supabase session creation returned no session.");
    return { ok: false, message: "Could not create the session. Please try again." };
  }

  revalidatePath("/");
  return { ok: true, sessionId: session.session_id, code: session.code };
}

export async function joinGuidanceSession(
  code: string,
): Promise<SessionActionResult> {
  const normalizedCode = code.trim().toUpperCase();
  if (!/^[A-F0-9]{6}$/.test(normalizedCode)) {
    return { ok: false, message: "Enter a valid 6-character session code." };
  }

  const { supabase, user } = await getAuthenticatedContext();
  if (!user) {
    return { ok: false, message: "Sign in before joining a session." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Supabase profile lookup failed:", profileError.message);
    return { ok: false, message: "Could not verify your account role." };
  }
  if (profile?.role !== "specialist") {
    return {
      ok: false,
      message: "Joining a session requires a specialist account.",
    };
  }

  const { data, error } = await supabase.rpc("join_guidance_session", {
    p_code: normalizedCode,
  });

  if (error) {
    console.error("Supabase session join failed:", error.message);
    return { ok: false, message: "That session code is unavailable." };
  }

  const session = data?.[0];
  if (!session) {
    console.error("Supabase session join returned no session.");
    return { ok: false, message: "That session code is unavailable." };
  }

  revalidatePath("/");
  return { ok: true, sessionId: session.session_id };
}

export async function closeGuidanceSession(formData: FormData) {
  const sessionId = formData.get("session_id");
  if (
    typeof sessionId !== "string"
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sessionId)
  ) {
    throw new Error("Invalid session identifier.");
  }

  const { supabase, user } = await getAuthenticatedContext();
  if (!user) {
    redirect("/login");
  }

  const { error } = await supabase.rpc("close_guidance_session", {
    p_session_id: sessionId,
  });

  if (error) {
    console.error("Supabase session close failed:", error.message);
    throw new Error("Could not close the session.");
  }

  revalidatePath("/");
  revalidatePath(`/sessions/${sessionId}`);
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    console.error("Supabase sign out failed:", error.message);
    throw new Error("Could not sign out. Please try again.");
  }
  redirect("/login");
}
