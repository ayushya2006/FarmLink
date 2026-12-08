import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { jsonError } from "@/lib/validation";
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) { try { const current = await getApiUser(["buyer"]); if (!current) return jsonError("Buyer authentication required.", 401); const { id } = await context.params; const supabase = await createClient(); const { data, error } = await supabase.from("produce_listings").select("*,farmer:profiles!farmer_id(id,full_name,business_name,location)").eq("id", id).eq("status", "active").single(); if (error) return jsonError("Listing not found.", 404); return NextResponse.json({ listing: data }); } catch (error) { return jsonError(error instanceof Error ? error.message : "Unauthorized.", 401); } }
