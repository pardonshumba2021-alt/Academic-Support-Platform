"use client";

import { Printer, FileSpreadsheet, Download, Mail, MessageCircle } from "lucide-react";
import type { DocumentBrand } from "@/lib/documents/brand";
import {
  buildShareText,
  downloadCsv,
  downloadExcel,
  openPrintableDocument,
  shareViaEmail,
  shareViaWhatsApp,
} from "@/lib/documents/export";

export default function HistoryExportBar({
  rows,
  page,
  brand,
}: {
  rows: any[];
  page: number;
  brand: DocumentBrand;
}) {
  const headers = ["Timestamp", "Action", "Entity", "Record ID", "Actor ID"];
  const matrix = rows.map((r) => [
    r.created_at || "",
    r.action || "",
    r.entity || "",
    r.record_id || "",
    r.actor_id || "system/migration",
  ]);
  const stamp = new Date().toISOString().slice(0, 10);
  const fileBase = `asp-change-history-p${page}-${stamp}`;

  const printDoc = () =>
    openPrintableDocument({
      filename: fileBase,
      badge: "AUDIT HISTORY REPORT",
      title: `Workspace Change History (Page ${page})`,
      subtitle: "Append-only governance and revision audit log.",
      documentNo: `HIST-${stamp}-P${page}`,
      brand,
      meta: [
        { label: "Records exported", value: String(rows.length) },
        { label: "Page", value: String(page) },
      ],
      tables: [{ caption: "Recorded Changes", headers, rows: matrix }],
    });

  const shareText = () =>
    buildShareText({
      brand,
      docLabel: "Workspace Change History Report",
      documentNo: `HIST-${stamp}-P${page}`,
      lines: [
        ["Page", String(page)],
        ["Records on page", String(rows.length)],
        ["Export date", stamp],
      ],
    });

  return (
    <div className="module-toolbar" style={{ marginBottom: 14 }}>
      <span className="table-count">{rows.length} history entries on page {page}</span>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginLeft: "auto" }}>
        <button type="button" className="exec-button ghost" onClick={printDoc}>
          <Printer size={13} /> Print / PDF
        </button>
        <button
          type="button"
          className="exec-button ghost"
          onClick={() => downloadCsv(fileBase, headers, matrix)}
        >
          <Download size={13} /> CSV
        </button>
        <button
          type="button"
          className="exec-button ghost"
          onClick={() =>
            downloadExcel(
              fileBase,
              "Change History",
              headers,
              matrix,
              brand,
              `Append-only audit history (page ${page})`,
            )
          }
        >
          <FileSpreadsheet size={13} /> Excel
        </button>
        <button
          type="button"
          className="exec-button ghost"
          onClick={() => shareViaEmail(`${brand.name} — Change History (${stamp})`, shareText())}
        >
          <Mail size={13} /> Email
        </button>
        <button
          type="button"
          className="exec-button ghost"
          onClick={() => shareViaWhatsApp(shareText())}
        >
          <MessageCircle size={13} /> WhatsApp
        </button>
      </div>
    </div>
  );
}
