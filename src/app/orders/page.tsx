import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { BuyerOrders } from "./orders";
import "../management.css";

export default function OrdersPage() {
  return <Suspense fallback={<main className="management-page">Loading orders…</main>}><OrdersGate /></Suspense>;
}

async function OrdersGate() {
  await io();
  await requireRole(["buyer"], "/orders");
  return <BuyerOrders />;
}
