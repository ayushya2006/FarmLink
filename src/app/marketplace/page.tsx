import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { Marketplace } from "./marketplace";
import "../management.css";
export default function MarketplacePage() { return <Suspense fallback={<main className="management-page">Loading marketplace…</main>}><MarketplaceGate /></Suspense>; }
async function MarketplaceGate() { await io(); await requireRole(["buyer"]); return <Marketplace />; }
