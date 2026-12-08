import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { jsonError } from "@/lib/validation";

export async function GET() {
  try {
    const current = await getApiUser(["buyer", "farmer"]);
    if (!current) return jsonError("Authentication required.", 401);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("notifications")
      .select("id,title,body,read_at,created_at,quotation_id")
      .eq("user_id", current.user.id)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error) return jsonError(error.message, 500);
    return NextResponse.json({ notifications: data ?? [] });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to load notifications.", 500);
  }
}
