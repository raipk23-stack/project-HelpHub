"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthActionState = {
  error?: string;
  notice?: string;
};

export async function requestPasswordReset(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const emailValue = formData.get("email");
  if (typeof emailValue !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue.trim())) {
    return { error: "Enter a valid email address." };
  }

  const requestOrigin = (await headers()).get("origin");
  if (!requestOrigin) {
    return { error: "Could not determine the password reset return address." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(emailValue.trim().toLowerCase(), {
    redirectTo: new URL("/auth/reset-password", requestOrigin).toString(),
  });
  if (error) {
    return { error: "Could not send the password reset email." };
  }
  return { notice: "If an account exists for that email, a password reset link has been sent." };
}

export async function authenticate(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const mode = formData.get("mode");
  const emailValue = formData.get("email");
  const passwordValue = formData.get("password");
  const nameValue = formData.get("full_name");
  const expectedRoleValue = formData.get("expected_role");

  if (
    (mode !== "signin" && mode !== "signup")
    || typeof emailValue !== "string"
    || typeof passwordValue !== "string"
    || (expectedRoleValue !== "clinician" && expectedRoleValue !== "specialist")
  ) {
    return { error: "Enter your email and password." };
  }
  const expectedRole = expectedRoleValue;
  if (mode === "signup" && expectedRole !== "clinician") {
    return { error: "Specialist accounts must be assigned by a project administrator." };
  }

  const email = emailValue.trim().toLowerCase();
  const password = passwordValue;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { error: "Enter a valid email address." };
  }
  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }

  const supabase = await createClient();

  if (mode === "signin") {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      return { error: "Sign-in failed. Check your email and password." };
    }

    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      await supabase.auth.signOut();
      return { error: "Could not verify the signed-in account." };
    }
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", userData.user.id)
      .maybeSingle();
    if (profileError || !profile) {
      await supabase.auth.signOut();
      return { error: "Could not verify the account role." };
    }
    if (profile.role !== expectedRole) {
      await supabase.auth.signOut();
      return {
        error:
          expectedRole === "specialist"
            ? "This account is not assigned as a specialist."
            : "This account is not assigned as a clinician.",
      };
    }

    redirect("/");
  }

  if (typeof nameValue !== "string" || !nameValue.trim()) {
    return { error: "Enter your name." };
  }
  if (nameValue.trim().length > 100) {
    return { error: "Name must be 100 characters or fewer." };
  }

  const requestOrigin = (await headers()).get("origin");
  if (!requestOrigin) {
    return { error: "Could not determine the sign-up return address." };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: nameValue.trim() },
      emailRedirectTo: new URL("/auth/confirm", requestOrigin).toString(),
    },
  });

  if (error) {
    return { error: "Could not create the account. Check the details and try again." };
  }
  if (!data.session) {
    return { notice: "Check your email to confirm the account, then sign in." };
  }

  redirect("/");
}
