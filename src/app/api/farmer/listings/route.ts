import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { jsonError, parseListingPayload } from "@/lib/validation";

export async function GET() { try { const current = await getApiUser(["farmer"]); if (!current) return jsonError("Farmer authentication required.", 401); const supabase = await createClient(); const { data, error } = await supabase.from("produce_listings").select("*").eq("farmer_id", current.user.id).order("updated_at", { ascending: false }); if (error) return jsonError(error.message, 500); return NextResponse.json({ listings: data ?? [] }); } catch (error) { return jsonError(error instanceof Error ? error.message : "Unauthorized.", 401); } }
export async function POST(request: Request) { try { const current = await getApiUser(["farmer"]); if (!current) return jsonError("Farmer authentication required.", 401); const payload = parseListingPayload(await request.json()); const supabase = await createClient(); const { data, error } = await supabase.from("produce_listings").insert({ ...payload, farmer_id: current.user.id }).select().single(); if (error) return jsonError(error.message, 400); return NextResponse.json({ listing: data }, { status: 201 }); } catch (error) { return jsonError(error instanceof Error ? error.message : "Unable to create listing.", 400); } }
