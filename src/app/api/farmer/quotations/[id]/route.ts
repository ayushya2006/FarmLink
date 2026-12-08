import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { jsonError } from "@/lib/validation";

const allowedStatuses = ["accepted", "rejected"] as const;
type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const current = await getApiUser(["farmer"]);
    if (!current) return jsonError("Farmer authentication required.", 401);
    const body = await request.json() as { status?: string };
    if (!body.status || !allowedStatuses.includes(body.status as (typeof allowedStatuses)[number])) return jsonError("Status must be accepted or rejected.");
    const { id } = await context.params;
    const supabase = await createClient();
    const { data: quotation, error: updateError } = await supabase
      .from("quotations")
      .update({ status: body.status })
      .eq("id", id)
      .eq("farmer_id", current.user.id)
      .in("status", ["sent", "negotiating"])
      .select("id,quantity,unit_price,status,notes,created_at,buyer_id,buyer:profiles!buyer_id(full_name,business_name),listing:produce_listings!listing_id(crop,variety,unit)")
      .maybeSingle();
    if (updateError) return jsonError(updateError.message, 400);
    if (!quotation) return jsonError("Quotation was not found or has already been decided.", 409);

    const { data: existingOrder, error: orderError } = await supabase.from("orders").select("id").eq("quotation_id", quotation.id).eq("farmer_id", current.user.id).maybeSingle();
    if (orderError) return jsonError(orderError.message, 500);

    const listing = Array.isArray(quotation.listing) ? quotation.listing[0] : quotation.listing;
    const { error: notificationError } = await supabase.from("notifications").upsert({
      user_id: quotation.buyer_id,
      quotation_id: quotation.id,
      title: `Quotation ${body.status}`,
      body: `Your quotation for ${listing?.crop ?? "produce"} was ${body.status} by the farmer.`,
    }, { onConflict: "quotation_id,title", ignoreDuplicates: true });
    const quotationForClient = { ...quotation, listing };
    delete quotationForClient.buyer_id;
    const safeQuotation = { ...quotationForClient, order_exists: Boolean(existingOrder) };
    return NextResponse.json({ quotation: safeQuotation, notificationError: notificationError?.message });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to update quotation.", 500);
  }
}
