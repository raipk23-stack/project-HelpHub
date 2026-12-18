import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import Dashboard from "./dashboard";
import { getAuthenticatedContext } from "@/lib/supabase/auth";

export default function Home() {
  return (
    <Suspense fallback={<main className="page-loading">Loading your workspace…</main>}>
      <AuthenticatedDashboard />
    </Suspense>
  );
}

async function AuthenticatedDashboard() {
  await connection();
  const { supabase, user } = await getAuthenticatedContext();
  if (!user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Could not load HelpHub profile:", profileError);
    throw new Error(
      `Could not load your HelpHub profile: ${profileError.code ?? "unknown"} ${profileError.message}`,
      { cause: profileError },
    );
  }
  if (!profile) {
    throw new Error("Your profile is missing. Apply the HelpHub database migration.");
  }

  const { data: recentSessions, error: sessionsError } = await supabase
    .from("sessions")
    .select("id, code, status, created_at")
    .order("created_at", { ascending: false })
    .limit(4);

  if (sessionsError) {
    throw new Error("Could not load recent sessions.", { cause: sessionsError });
  }

  return (
    <Dashboard
      displayName={profile.full_name || user.email || "HelpHub user"}
      role={profile.role}
      recentSessions={recentSessions}
    />
  );
}
