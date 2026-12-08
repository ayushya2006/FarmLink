import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { MarketplaceDetail } from "./marketplace-detail";
import "../../management.css";
export default function MarketplaceDetailPage({ params }: { params: Promise<{ id: string }> }) { return <Suspense fallback={<main className="management-page">Loading listing…</main>}><MarketplaceDetailGate params={params} /></Suspense>; }
async function MarketplaceDetailGate({ params }: { params: Promise<{ id: string }> }) { await io(); await requireRole(["buyer"]); return <MarketplaceDetail id={(await params).id} />; }
