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
      .from("quotations")
      .select("id,quantity,unit_price,status,notes,created_at,farmer:profiles!farmer_id(full_name,business_name,location),listing:produce_listings!listing_id(crop,variety,unit,location)")
      .eq("buyer_id", current.user.id)
      .eq("status", "accepted")
      .order("created_at", { ascending: false });
    if (error) return jsonError(error.message, 500);
    return NextResponse.json({ quotations: (data ?? []).map((quotation) => ({
      ...quotation,
      farmer: Array.isArray(quotation.farmer) ? quotation.farmer[0] ?? null : quotation.farmer,
      listing: Array.isArray(quotation.listing) ? quotation.listing[0] ?? null : quotation.listing,
    })) });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to load accepted quotations.", 500);
  }
}
