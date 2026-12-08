import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { jsonError } from "@/lib/validation";

export async function GET() {
  try {
    const current = await getApiUser(["buyer"]);
    if (!current) return jsonError("Buyer authentication required.", 401);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("orders")
      .select("id,quotation_id,status,total_amount,pickup_location,delivery_location,created_at,updated_at,farmer:profiles!farmer_id(full_name,business_name),quotation:quotations!quotation_id(quantity,unit_price,listing:produce_listings!listing_id(crop,variety,unit))")
      .eq("buyer_id", current.user.id)
      .order("created_at", { ascending: false });
    if (error) return jsonError(error.message, 500);
    return NextResponse.json({ orders: data ?? [] });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to load orders.", 500);
  }
}

export async function POST(request: Request) {
  try {
    const current = await getApiUser(["buyer"]);
    if (!current) return jsonError("Buyer authentication required.", 401);
    const body = await request.json() as { quotation_id?: string; delivery_location?: string };
    if (!body.quotation_id || !body.delivery_location?.trim()) return jsonError("Quotation and delivery location are required.");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("confirm_quotation_order", {
      p_quotation_id: body.quotation_id,
      p_delivery_location: body.delivery_location.trim(),
    });
    if (error) return jsonError(error.message, error.message.includes("Only accepted") ? 409 : 400);
    return NextResponse.json({ order: data }, { status: 201 });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to confirm order.", 500);
  }
}
