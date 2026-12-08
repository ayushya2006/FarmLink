import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { jsonError, parseListingPayload } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };
export async function PATCH(request: Request, context: Context) { try { const current = await getApiUser(["farmer"]); if (!current) return jsonError("Farmer authentication required.", 401); const { id } = await context.params; const body = await request.json(); const payload = parseListingPayload(body); const supabase = await createClient(); const { data, error } = await supabase.from("produce_listings").update(payload).eq("id", id).eq("farmer_id", current.user.id).select().single(); if (error) return jsonError(error.message, 400); return NextResponse.json({ listing: data }); } catch (error) { return jsonError(error instanceof Error ? error.message : "Unable to update listing.", 400); } }
export async function DELETE(_request: Request, context: Context) { try { const current = await getApiUser(["farmer"]); if (!current) return jsonError("Farmer authentication required.", 401); const { id } = await context.params; const supabase = await createClient(); const { error } = await supabase.from("produce_listings").delete().eq("id", id).eq("farmer_id", current.user.id); if (error) return jsonError(error.message, 400); return new NextResponse(null, { status: 204 }); } catch (error) { return jsonError(error instanceof Error ? error.message : "Unable to delete listing.", 400); } }
