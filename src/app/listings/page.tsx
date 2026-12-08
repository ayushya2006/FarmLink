import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { ListingsManager } from "./listings-manager";
import "../management.css";
export default function ListingsPage() { return <Suspense fallback={<main className="management-page">Loading listings…</main>}><ListingsGate /></Suspense>; }
async function ListingsGate() {
  // Authentication reads Supabase cookies and validates token expiry. Keep
  // that request-specific work out of the Cache Components prerender.
  await io();
  const current = await requireRole(["farmer"], "/listings");
  return <ListingsManager farmerName={current.profile?.full_name ?? "Farmer"} />;
}
