"use client";
import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, FolderLock } from "lucide-react";
import OrderFilesPanel from "./OrderFilesPanel";

type StudentOrderOption = {
  id: string;
  order_code: string;
  subject: string;
  status: string;
};

export default function StudentFilesVault({
  orders,
  currentUserId,
  currentRole,
}: {
  orders: StudentOrderOption[];
  currentUserId: string;
  currentRole: string;
}) {
  const [selectedOrderId, setSelectedOrderId] = useState(orders[0]?.id || "");
  const active = orders.find((o) => o.id === selectedOrderId) || orders[0];

  if (orders.length === 0) {
    return (
      <section className="panel panel-body" style={{ textAlign: "center", padding: 40 }}>
        <FolderLock size={34} color="#8dd5c3" style={{ margin: "0 auto 12px" }} />
        <h2 style={{ fontFamily: "Georgia, serif", margin: "0 0 8px" }}>No orders yet</h2>
        <p className="quiet-note" style={{ maxWidth: 460, margin: "0 auto 18px" }}>
          Files are securely attached to your ASP order ID so your briefs, datasets, photos, and
          completed work stay private and organized. Submit your first order to upload documents.
        </p>
        <Link href="/dashboard/orders/new" className="exec-button primary">
          Start a new order <ArrowUpRight size={14} />
        </Link>
      </section>
    );
  }

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <section className="panel panel-body">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <label style={{ display: "grid", gap: 6, flex: "1 1 280px", maxWidth: 520, fontSize: 11 }}>
            <span>SELECT ORDER TO UPLOAD OR DOWNLOAD FILES</span>
            <select
              className="workspace-input"
              value={active?.id || ""}
              onChange={(e) => setSelectedOrderId(e.target.value)}
            >
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.order_code} — {o.subject || "Learning request"} ({o.status.replace(/_/g, " ")})
                </option>
              ))}
            </select>
          </label>
          <Link href="/dashboard/orders" className="exec-button ghost">
            View all my orders <ArrowUpRight size={13} />
          </Link>
        </div>
      </section>

      {active && (
        <section className="panel panel-body">
          <OrderFilesPanel
            key={active.id}
            orderId={active.id}
            orderCode={active.order_code}
            mode="student"
            currentUserId={currentUserId}
            currentRole={currentRole}
          />
        </section>
      )}
    </div>
  );
}
