import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { summarizeSupabaseError } from "@/lib/supabase/diagnostics";

export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  let authResult;
  try {
    authResult = await supabase.auth.getUser();
  } catch (error) {
    console.error("[FarmLink] Supabase auth.getUser failed", summarizeSupabaseError(error));
    throw error;
  }
  const { data: { user }, error } = authResult;
  if (error) {
    console.error("[FarmLink] Supabase auth.getUser returned an error", summarizeSupabaseError(error));
    const status = "status" in error && typeof error.status === "number" ? error.status : undefined;
    if (error.name === "AuthSessionMissingError" || status === 401) return null;
    throw error;
  }
  console.info(`[FarmLink] auth.getUser completed authenticated=${Boolean(user)} userId=${user?.id ?? "none"}`);
  if (!user) return null;
  let { data: profile, error: profileError } = await supabase.from("profiles").select("id, full_name, business_name, role, phone, location").eq("id", user.id).maybeSingle();
  if (!profile && !profileError) {
    const metadataRole = String(user.user_metadata?.role ?? "");
    const role = ["farmer", "buyer", "logistics"].includes(metadataRole) ? metadataRole : "farmer";
    const fullName = String(user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "FarmLink user").trim();
    const phone = String(user.user_metadata?.phone ?? "").trim();
    console.info(`[FarmLink] profile missing; attempting authenticated provisioning userId=${user.id} role=${role}`);
    const created = await supabase.from("profiles").insert({ id: user.id, role, full_name: fullName || "FarmLink user", phone }).select("id, full_name, business_name, role, phone, location").single();
    profile = created.data;
    profileError = created.error;
    if (profileError) console.error("[FarmLink] profile provisioning failed", summarizeSupabaseError(profileError));
  }
  if (profileError) console.error("[FarmLink] Supabase profile lookup failed", summarizeSupabaseError(profileError));
  console.info(`[FarmLink] profile lookup completed userId=${user.id} profileFound=${Boolean(profile)} role=${profile?.role ?? "none"}`);
  return { user, profile, profileError };
});

export async function requireUser(nextPath = "/") {
  const current = await getCurrentUser();
  if (!current) {
    console.error(`[FarmLink] requireUser redirect reason=no-authenticated-session nextPath=${nextPath}`);
    redirect(`/auth/login?next=${encodeURIComponent(nextPath)}`);
  }
  return current;
}

export async function requireRole(roles: string[], nextPath = "/") {
  const current = await requireUser(nextPath);
  if (current.profileError) throw current.profileError;
  if (!current.profile) {
    console.error(`[FarmLink] requireRole redirect reason=profile-missing requiredRoles=${roles.join(",")} userId=${current.user.id}`);
    redirect("/?error=not-authorized");
  }
  if (!roles.includes(current.profile.role)) {
    console.error(`[FarmLink] requireRole redirect reason=role-mismatch requiredRoles=${roles.join(",")} returnedRole=${current.profile.role} userId=${current.user.id}`);
    redirect("/?error=not-authorized");
  }
  return current;
}

export async function getApiUser(roles: string[]) {
  const current = await getCurrentUser();
  if (current?.profileError) throw current.profileError;
  if (!current || !current.profile || !roles.includes(current.profile.role)) return null;
  return current;
}
