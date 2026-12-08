import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

type Buyer = { full_name?: string; business_name?: string | null } | null;
type ListingRef = { crop?: string } | null;

export async function GET() {
  try {
    const current = await getCurrentUser();
    if (!current) return NextResponse.json({ error: "Farmer authentication required." }, { status: 401 });
    if (current.profileError) return NextResponse.json({ error: "Unable to read the authenticated profile.", details: current.profileError.message }, { status: 503 });
    if (!current.profile || current.profile.role !== "farmer") return NextResponse.json({ error: "Farmer authentication required." }, { status: 403 });
    const supabase = await createClient();
    const userId = current.user.id;
    const [listingResult, quotationResult, orderResult] = await Promise.all([
      supabase.from("produce_listings").select("id,crop,variety,quality_grade,quantity,unit,price_per_unit,location,available_from,available_until,status,created_at,updated_at").eq("farmer_id", userId).order("updated_at", { ascending: false }),
      supabase.from("quotations").select("id,listing_id,quantity,unit_price,status,created_at,notes,buyer:profiles!buyer_id(full_name,business_name),listing:produce_listings!listing_id(crop)").eq("farmer_id", userId).order("created_at", { ascending: false }),
      supabase.from("orders").select("id,status,total_amount,delivery_location,created_at,updated_at").eq("farmer_id", userId).order("updated_at", { ascending: false }),
    ]);
    const { data: listings, error: listingError } = listingResult;
    const { data: quotations, error: quoteError } = quotationResult;
    const { data: orders, error: orderError } = orderResult;
    if (listingError || quoteError || orderError) throw new Error(listingError?.message ?? quoteError?.message ?? orderError?.message ?? "Unable to load dashboard data.");
    const ownedListings = listings ?? [];
    const incoming = quotations ?? [];
    const ownedOrders = orders ?? [];
    const activities = [
      ...incoming.slice(0, 5).map((item) => {
        const buyer = item.buyer as Buyer;
        const listing = item.listing as ListingRef;
        return { type: "enquiry", title: "Buyer enquiry received", body: `${buyer?.business_name ?? buyer?.full_name ?? "A buyer"} requested ${listing?.crop ?? "produce"}.`, created_at: item.created_at };
      }),
      ...ownedOrders.slice(0, 5).map((item) => {
        const orderStatus = item.status.replace("_", " ");
        const orderTitle = `Order ${orderStatus}`;
        const orderBody = `Order ${item.id.slice(0, 8)} is headed to ${item.delivery_location}.`;
        return { type: "order", title: orderTitle, body: orderBody, created_at: item.updated_at };
      }),
    ].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);
    return NextResponse.json({ profile: current.profile, metrics: { activeListings: ownedListings.filter((item) => item.status === "active").length, availableQuantity: ownedListings.filter((item) => item.status === "active").reduce((sum, item) => sum + Number(item.quantity), 0), incomingEnquiries: incoming.filter((item) => ["sent", "negotiating"].includes(item.status)).length, pendingOrders: ownedOrders.filter((item) => ["pending", "confirmed", "in_transit"].includes(item.status)).length }, listings: ownedListings, orders: ownedOrders, activities });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load dashboard." }, { status: 500 });
  }
}
