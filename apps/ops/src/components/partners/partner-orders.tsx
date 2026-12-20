"use client";
import { OrdersList } from "@/components/investigation/orders-list";
export function PartnerOrders() {
  return (
    <div className="min-w-0 rounded-xl bg-card p-4 sm:p-5">
      <OrdersList embedded />
    </div>
  );
}
