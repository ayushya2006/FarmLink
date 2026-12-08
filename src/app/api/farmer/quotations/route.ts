import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { jsonError } from "@/lib/validation";

export async function GET() {
  try {
    const current = await getApiUser(["farmer"]);
    if (!current) return jsonError("Farmer authentication required.", 401);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("quotations")
      .select("id,quantity,unit_price,status,notes,created_at,buyer:profiles!buyer_id(full_name,business_name),listing:produce_listings!listing_id(crop,variety,unit)")
      .eq("farmer_id", current.user.id)
      .order("created_at", { ascending: false });
    if (error) return jsonError(error.message, 500);
    const quotations = (data ?? []).map((quotation) => ({
      ...quotation,
      buyer: Array.isArray(quotation.buyer) ? quotation.buyer[0] ?? null : quotation.buyer,
      listing: Array.isArray(quotation.listing) ? quotation.listing[0] ?? null : quotation.listing,
    }));
    const quotationIds = quotations.map((quotation) => quotation.id);
    const orderState = quotationIds.length === 0 ? { data: [], error: null } : await supabase.from("orders").select("quotation_id").in("quotation_id", quotationIds).eq("farmer_id", current.user.id);
    if (orderState.error) return jsonError(orderState.error.message, 500);
    const existingOrders = new Set((orderState.data ?? []).map((order) => order.quotation_id));
    return NextResponse.json({ quotations: quotations.map((quotation) => ({ ...quotation, order_exists: existingOrders.has(quotation.id) })) });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to load quotations.", 500);
  }
}
