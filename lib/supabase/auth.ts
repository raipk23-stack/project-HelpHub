import { createClient } from "./server";

export async function getAuthenticatedContext() {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error && error.name !== "AuthSessionMissingError") {
    throw new Error("Could not verify the Supabase session.", { cause: error });
  }

  return { supabase, user };
}
