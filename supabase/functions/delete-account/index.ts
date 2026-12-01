import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

import { corsHeaders, json, requireEnv } from "../_shared/http.ts";

// In-app account deletion (App Store Guideline 5.1.1(v) / Play Data safety).
// The signed-in user deletes their own account and data. We identify the caller
// from their JWT, delete their profile row (which cascades their data — garage,
// service records, reviews, reports, vehicle details), then delete the auth
// account so the login is gone. This is a real, permanent delete, not a
// deactivation.

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "Method not allowed." });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json(401, { error: "Missing Authorization header." });

  let supabaseUrl: string, anonKey: string, serviceRoleKey: string;
  try {
    supabaseUrl = requireEnv("SUPABASE_URL");
    anonKey = requireEnv("SUPABASE_ANON_KEY");
    serviceRoleKey = requireEnv("SUPABASE_SERVICE_ROLE_KEY");
  } catch (e) {
    return json(500, { error: e instanceof Error ? e.message : "Server not configured." });
  }

  // Identify the caller from their own token — we only ever delete the account
  // that is making the request.
  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const { data: me, error: meErr } = await caller.auth.getUser();
  if (meErr || !me?.user) return json(401, { error: "You are not signed in." });
  const authUserId = me.user.id;

  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });

  // 1. Delete the profile(s) tied to this login — cascades the user's data.
  const { error: profileErr } = await admin.from("profiles").delete().eq("auth_user_id", authUserId);
  if (profileErr) return json(500, { error: "Could not delete your data. Please try again." });

  // 2. Delete the auth account so the login no longer exists.
  const { error: authErr } = await admin.auth.admin.deleteUser(authUserId);
  if (authErr) return json(500, { error: "Your data was removed but the login could not be deleted. Please contact support." });

  return json(200, { deleted: true });
});
