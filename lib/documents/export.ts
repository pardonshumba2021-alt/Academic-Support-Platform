"use client";

import {
  defaultDocumentBrand,
  uniqueEmails,
  uniquePhones,
  type DocumentBrand,
} from "./brand";
export { downloadXlsx, buildXlsxBytes, type XlsxSheet } from "./xlsx";

export type PrintableTable = {
  caption?: string;
  headers: string[];
  rows: (string | number | boolean | null | undefined)[][];
  numericColumns?: number[];
  totalsRow?: (string | number | null | undefined)[];
};

export type PrintableDocument = {
  filename: string;
  badge: string;
  title: string;
  subtitle?: string;
  documentNo?: string;
  status?: string;
  issuedAt?: string;
  isDraft?: boolean;
  highlightAmount?: {
    label: string;
    value: string;
    note?: string;
  };
  meta?: { label: string; value: string }[];
  notes?: string[];
  tables?: PrintableTable[];
  signatures?: { label: string; value: string }[];
  includePaymentMethods?: boolean;
  disclaimer?: string;
  brand?: DocumentBrand;
};

const ASP_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="54" height="54" aria-hidden="true">
  <rect width="120" height="120" rx="24" fill="#0F2A44"/>
  <rect x="6" y="6" width="108" height="108" rx="19" fill="none" stroke="#F2A900" stroke-width="2.5" stroke-opacity="0.75"/>
  <polygon points="60,23 96,39 60,55 24,39" fill="#F2A900"/>
  <path d="M38 47v12c0 6 10 11 22 11s22-5 22-11V47l-22 10-22-10z" fill="#1E7F7D"/>
  <line x1="92" y1="41" x2="92" y2="62" stroke="#F2A900" stroke-width="2.8" stroke-linecap="round"/>
  <circle cx="92" cy="64" r="3.4" fill="#F2A900"/>
  <text x="60" y="96" font-size="23" text-anchor="middle" fill="#FFFFFF" font-family="Georgia, 'Times New Roman', serif" font-weight="700" letter-spacing="3">ASP</text>
</svg>`;

export function escapeHtml(input: unknown): string {
  return String(input ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeSpreadsheetText(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = typeof value === "boolean" ? (value ? "Yes" : "No") : String(value);
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

export function sanitizeFilename(raw: string, ext: string): string {
  const base =
    raw
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "asp-document";
  return `${base}.${ext}`;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Download RFC-4180 UTF-8 CSV (with BOM for seamless Microsoft Excel opening).
 */
export function downloadCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
) {
  const encode = (cell: unknown) => {
    const clean =
      typeof cell === "number" && Number.isFinite(cell)
        ? String(cell)
        : safeSpreadsheetText(cell);
    return `"${clean.replace(/"/g, '""')}"`;
  };
  const lines = [headers.map(encode).join(","), ...rows.map((r) => r.map(encode).join(","))];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  triggerBlobDownload(blob, sanitizeFilename(filename, "csv"));
}

/**
 * Download styled Excel-compatible SpreadsheetML workbook (.xls) with ASP letterhead.
 */
export function downloadExcel(
  filename: string,
  title: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
  brandInput?: DocumentBrand,
  subtitle?: string,
) {
  const brand = brandInput || defaultDocumentBrand;
  const sheetName = title.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || "ASP Report";
  const generated = new Date().toLocaleString("en-GB", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  const mergeAcross = Math.max(0, headers.length - 1);

  const xmlCell = (v: unknown, styleId: string) => {
    if (typeof v === "number" && Number.isFinite(v)) {
      return `<Cell ss:StyleID="${styleId}"><Data ss:Type="Number">${v}</Data></Cell>`;
    }
    return `<Cell ss:StyleID="${styleId}"><Data ss:Type="String">${escapeHtml(safeSpreadsheetText(v))}</Data></Cell>`;
  };

  const colWidths = headers.map((h, i) => {
    let maxLen = h.length;
    for (const r of rows) {
      const len = String(r[i] ?? "").length;
      if (len > maxLen) maxLen = len;
    }
    return Math.min(280, Math.max(85, Math.round(maxLen * 6.8 + 18)));
  });

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Font ss:FontName="Calibri" ss:Size="10" ss:Color="#1E293B"/>
      <Alignment ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="Brand">
      <Font ss:FontName="Calibri" ss:Size="14" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#0F2A44" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="Sub">
      <Font ss:FontName="Calibri" ss:Size="9" ss:Italic="1" ss:Color="#0F2A44"/>
      <Interior ss:Color="#FEF3C7" ss:Pattern="Solid"/>
      <Alignment ss:Horizontal="Left" ss:Vertical="Center"/>
    </Style>
    <Style ss:ID="Header">
      <Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
      <Interior ss:Color="#1E7F7D" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#0F2A44"/>
      </Borders>
      <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:WrapText="1"/>
    </Style>
    <Style ss:ID="Cell">
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
      <Alignment ss:Vertical="Center" ss:WrapText="1"/>
    </Style>
    <Style ss:ID="CellAlt">
      <Interior ss:Color="#F8FAFC" ss:Pattern="Solid"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#E2E8F0"/>
      </Borders>
      <Alignment ss:Vertical="Center" ss:WrapText="1"/>
    </Style>
  </Styles>
  <Worksheet ss:Name="${escapeHtml(sheetName)}">
    <Table>
      ${colWidths.map((w) => `<Column ss:Width="${w}"/>`).join("")}
      <Row ss:Height="28">
        <Cell ss:MergeAcross="${mergeAcross}" ss:StyleID="Brand"><Data ss:Type="String">${escapeHtml(brand.name)} — ${escapeHtml(title)}</Data></Cell>
      </Row>
      <Row ss:Height="20">
        <Cell ss:MergeAcross="${mergeAcross}" ss:StyleID="Sub"><Data ss:Type="String">${escapeHtml(subtitle || brand.tagline)} | Generated: ${escapeHtml(generated)}${brand.address ? ` | ${escapeHtml(brand.address)}` : ""}${uniqueEmails(brand.contacts || [], brand.email).length ? ` | ${escapeHtml(uniqueEmails(brand.contacts || [], brand.email).join(" / "))}` : ""}${uniquePhones(brand.contacts || [], brand.phone).length ? ` | ${escapeHtml(uniquePhones(brand.contacts || [], brand.phone).join(" / "))}` : ""}</Data></Cell>
      </Row>
      <Row ss:Height="8"/>
      <Row ss:Height="24">
        ${headers.map((h) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeHtml(h)}</Data></Cell>`).join("")}
      </Row>
      ${rows
        .map(
          (r, idx) =>
            `<Row>${headers.map((_, c) => xmlCell(r[c], idx % 2 === 1 ? "CellAlt" : "Cell")).join("")}</Row>`,
        )
        .join("\n      ")}
    </Table>
  </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], {
    type: "application/vnd.ms-excel;charset=utf-8;",
  });
  triggerBlobDownload(blob, sanitizeFilename(filename, "xls"));
}

function renderStatusTone(status?: string): string {
  const s = String(status || "").toLowerCase();
  if (["paid", "verified", "posted", "approved", "completed", "published", "active"].includes(s)) {
    return "background:#DCFCE7;color:#166534;border-color:#86EFAC;";
  }
  if (["overdue", "rejected", "cancelled", "blocked", "suspended"].includes(s)) {
    return "background:#FEE2E2;color:#991B1B;border-color:#FCA5A5;";
  }
  return "background:#FEF3C7;color:#92400E;border-color:#FCD34D;";
}

export function buildPrintableHtml(doc: PrintableDocument): string {
  const brand = doc.brand || defaultDocumentBrand;
  const generated =
    doc.issuedAt ||
    new Date().toLocaleString("en-GB", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

  const allEmails = uniqueEmails(brand.contacts || [], brand.email);
  const allPhones = uniquePhones(brand.contacts || [], brand.phone);
  const contactBits = [
    allEmails.join(" / "),
    allPhones.join(" / "),
    brand.canonicalUrl,
  ].filter(Boolean);

  const metaHtml =
    doc.meta && doc.meta.length > 0
      ? `<section class="meta-grid">${doc.meta
          .map(
            (m) =>
              `<div class="meta-card"><span class="meta-label">${escapeHtml(m.label)}</span><strong class="meta-val">${escapeHtml(m.value || "—")}</strong></div>`,
          )
          .join("")}</section>`
      : "";

  const tablesHtml = (doc.tables || [])
    .map((t) => {
      const numSet = new Set(t.numericColumns || []);
      return `<section class="table-block">
        ${t.caption ? `<h3 class="block-title">${escapeHtml(t.caption)}</h3>` : ""}
        <table>
          <thead>
            <tr>${t.headers
              .map(
                (h, i) =>
                  `<th class="${numSet.has(i) ? "num" : ""}">${escapeHtml(h)}</th>`,
              )
              .join("")}</tr>
          </thead>
          <tbody>
            ${
              t.rows.length > 0
                ? t.rows
                    .map(
                      (r) =>
                        `<tr>${t.headers
                          .map((_, i) => {
                            const val = r[i];
                            const txt =
                              val === null || val === undefined || val === ""
                                ? "—"
                                : typeof val === "boolean"
                                  ? val
                                    ? "Yes"
                                    : "No"
                                  : String(val);
                            return `<td class="${numSet.has(i) ? "num" : ""}">${escapeHtml(txt)}</td>`;
                          })
                          .join("")}</tr>`,
                    )
                    .join("")
                : `<tr><td colspan="${t.headers.length}" class="empty">No rows recorded for this document.</td></tr>`
            }
          </tbody>
          ${
            t.totalsRow
              ? `<tfoot><tr>${t.headers
                  .map(
                    (_, i) =>
                      `<td class="${numSet.has(i) ? "num" : ""}"><strong>${escapeHtml(t.totalsRow?.[i] ?? "")}</strong></td>`,
                  )
                  .join("")}</tr></tfoot>`
              : ""
          }
        </table>
      </section>`;
    })
    .join("");

  const paymentHtml = doc.includePaymentMethods
    ? `<section class="payment-box">
        <div class="payment-head">
          <h3>Accepted Payment Methods</h3>
          <span>Currencies: ${escapeHtml(brand.currencies)}</span>
        </div>
        <div class="payment-grid">
          ${brand.paymentChannels
            .map(
              (ch) =>
                `<div class="pay-item">
                  <strong>${escapeHtml(ch.name)}</strong>
                  <small>${escapeHtml(ch.currency)}</small>
                  <div class="pay-acct">${ch.account ? escapeHtml(ch.account) : "Verify account on confirmation"}</div>
                </div>`,
            )
            .join("")}
        </div>
        <p class="pay-note">${escapeHtml(brand.accountHolderNote)} Use <strong>${escapeHtml(doc.documentNo || "your invoice number")}</strong> as your payment reference and send proof of payment via WhatsApp${allPhones.length ? ` (${escapeHtml(allPhones.join(" or "))})` : ""} or email${allEmails.length ? ` (${escapeHtml(allEmails.join(" / "))})` : ""}. <strong>Never share PINs, passwords, OTPs, or full card numbers.</strong></p>
      </section>`
    : "";

  const notesHtml =
    doc.notes && doc.notes.length > 0
      ? `<section class="notes-box"><h3 class="block-title">Notes &amp; Details</h3>${doc.notes
          .map((n) => `<p>${escapeHtml(n)}</p>`)
          .join("")}</section>`
      : "";

  const sigHtml =
    doc.signatures && doc.signatures.length > 0
      ? `<section class="sig-grid">${doc.signatures
          .map(
            (s) =>
              `<div class="sig-item"><div class="sig-line"></div><strong>${escapeHtml(s.label)}</strong><span>${escapeHtml(s.value || "Pending")}</span></div>`,
          )
          .join("")}</section>`
      : "";

  const docTitle = `${doc.documentNo ? `${doc.documentNo} — ` : ""}${doc.title} | ${brand.name}`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${escapeHtml(docTitle)}</title>
  <style>
    @page { size: A4; margin: 13mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0F172A;
      background: #E2E8F0;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      padding: 10px 20px;
      background: #0F2A44;
      color: #FFFFFF;
      border-bottom: 3px solid #F2A900;
      font-size: 13px;
    }
    .toolbar-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .btn {
      border: 0;
      border-radius: 6px;
      padding: 8px 14px;
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
    }
    .btn-primary { background: #F2A900; color: #0F2A44; }
    .btn-ghost { background: rgba(255,255,255,0.14); color: #FFFFFF; }
    .sheet {
      position: relative;
      width: min(210mm, 100%);
      min-height: 270mm;
      margin: 18px auto;
      padding: 18mm 16mm;
      background: #FFFFFF;
      box-shadow: 0 12px 40px rgba(15, 42, 68, 0.18);
      border-radius: 4px;
    }
    .watermark {
      position: absolute;
      top: 42%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-28deg);
      font-size: 64px;
      font-weight: 800;
      letter-spacing: 8px;
      color: rgba(15, 42, 68, 0.06);
      pointer-events: none;
      white-space: nowrap;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 18px;
      padding-bottom: 14px;
      border-bottom: 3px solid #0F2A44;
    }
    .brand { display: flex; align-items: center; gap: 14px; }
    .brand h1 {
      margin: 0;
      font-size: 18px;
      letter-spacing: 0.4px;
      color: #0F2A44;
      font-family: Georgia, "Times New Roman", serif;
    }
    .brand-tagline { margin: 2px 0 0; font-size: 11px; color: #1E7F7D; font-weight: 600; }
    .brand-contact { margin: 5px 0 0; font-size: 10.5px; color: #475569; line-height: 1.45; }
    .doc-badge-wrap { text-align: right; min-width: 190px; }
    .doc-badge {
      display: inline-block;
      background: #0F2A44;
      color: #F2A900;
      padding: 5px 11px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 1px;
      text-transform: uppercase;
    }
    .doc-no { margin: 7px 0 2px; font-size: 16px; font-weight: 700; color: #0F2A44; }
    .doc-date { margin: 0; font-size: 10.5px; color: #64748B; }
    .status-pill {
      display: inline-block;
      margin-top: 6px;
      padding: 2px 9px;
      border-radius: 999px;
      border: 1px solid;
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .title-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      margin: 18px 0 14px;
    }
    .title-row h2 { margin: 0; font-size: 21px; color: #0F2A44; }
    .title-row p { margin: 4px 0 0; font-size: 12px; color: #475569; max-width: 480px; }
    .amount-box {
      background: #0F2A44;
      color: #FFFFFF;
      padding: 12px 18px;
      border-radius: 8px;
      border-left: 4px solid #F2A900;
      text-align: right;
      min-width: 180px;
    }
    .amount-box span { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: 0.8px; color: #FCD34D; }
    .amount-box strong { display: block; font-size: 22px; margin-top: 2px; }
    .amount-box small { display: block; font-size: 10px; color: #CBD5E1; margin-top: 2px; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
      margin: 14px 0 18px;
    }
    .meta-card {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 6px;
      padding: 9px 11px;
    }
    .meta-label {
      display: block;
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #64748B;
      margin-bottom: 3px;
    }
    .meta-val { font-size: 12px; color: #0F172A; word-break: break-word; }
    .block-title {
      margin: 0 0 8px;
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.7px;
      color: #0F2A44;
    }
    .table-block { margin: 16px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; }
    thead th {
      background: #0F2A44;
      color: #FFFFFF;
      text-align: left;
      padding: 7px 8px;
      font-size: 9.5px;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }
    tbody td {
      padding: 7px 8px;
      border-bottom: 1px solid #E2E8F0;
      vertical-align: top;
      word-break: break-word;
    }
    tbody tr:nth-child(even) { background: #F8FAFC; }
    tfoot td {
      padding: 8px;
      background: #EFF6FF;
      border-top: 2px solid #0F2A44;
      border-bottom: 2px solid #0F2A44;
    }
    .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .empty { text-align: center; color: #64748B; padding: 18px; font-style: italic; }
    .notes-box {
      margin: 14px 0;
      padding: 11px 14px;
      background: #F8FAFC;
      border-left: 3px solid #1E7F7D;
      font-size: 11.5px;
      color: #334155;
      line-height: 1.5;
    }
    .notes-box p { margin: 4px 0; }
    .payment-box {
      margin-top: 18px;
      padding: 12px 14px;
      border: 1px solid #CBD5E1;
      border-top: 3px solid #1E7F7D;
      border-radius: 6px;
      background: #F8FAFC;
      page-break-inside: avoid;
    }
    .payment-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 8px;
    }
    .payment-head h3 { margin: 0; font-size: 11.5px; text-transform: uppercase; color: #0F2A44; letter-spacing: 0.5px; }
    .payment-head span { font-size: 10px; color: #1E7F7D; font-weight: 600; }
    .payment-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
      gap: 8px;
    }
    .pay-item {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 5px;
      padding: 7px 9px;
      font-size: 10.5px;
    }
    .pay-item strong { display: block; color: #0F2A44; font-size: 10.5px; }
    .pay-item small { color: #64748B; font-size: 9.5px; }
    .pay-acct { margin-top: 4px; font-weight: 600; color: #0F172A; font-size: 10.5px; word-break: break-all; }
    .pay-note { margin: 9px 0 0; font-size: 9.5px; color: #475569; line-height: 1.45; }
    .sig-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 18px;
      margin-top: 24px;
      page-break-inside: avoid;
    }
    .sig-item { font-size: 10.5px; color: #334155; }
    .sig-line { border-bottom: 1px solid #94A3B8; height: 22px; margin-bottom: 5px; }
    .sig-item strong { display: block; color: #0F2A44; font-size: 10px; text-transform: uppercase; }
    .footer {
      margin-top: 24px;
      padding-top: 10px;
      border-top: 1px solid #CBD5E1;
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 9px;
      color: #64748B;
      line-height: 1.4;
    }
    @media print {
      body { background: #FFFFFF; }
      .toolbar { display: none !important; }
      .sheet {
        margin: 0;
        padding: 0;
        width: 100%;
        min-height: auto;
        box-shadow: none;
        border-radius: 0;
      }
      thead { display: table-header-group; }
      tr { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>${escapeHtml(brand.name)}</strong> · Use Print → "Save as PDF" to download a PDF copy.</span>
    <div class="toolbar-actions">
      <button class="btn btn-primary" onclick="window.print()">Print / Save as PDF</button>
      <button class="btn btn-ghost" onclick="window.close()">Close</button>
    </div>
  </div>
  <main class="sheet">
    ${doc.isDraft ? `<div class="watermark">DRAFT</div>` : ""}
    <header class="header">
      <div class="brand">
        ${ASP_LOGO_SVG}
        <div>
          <h1>${escapeHtml(brand.name)}</h1>
          <p class="brand-tagline">${escapeHtml(brand.tagline)}</p>
          <p class="brand-contact">
            ${brand.legalName !== brand.name ? `${escapeHtml(brand.legalName)}<br/>` : ""}
            ${brand.address ? `<strong>${escapeHtml(brand.address)}</strong><br/>` : ""}
            ${contactBits.map(escapeHtml).join(" · ")}
          </p>
        </div>
      </div>
      <div class="doc-badge-wrap">
        <span class="doc-badge">${escapeHtml(doc.badge)}</span>
        ${doc.documentNo ? `<p class="doc-no">${escapeHtml(doc.documentNo)}</p>` : ""}
        <p class="doc-date">Generated: ${escapeHtml(generated)}</p>
        ${doc.status ? `<span class="status-pill" style="${renderStatusTone(doc.status)}">${escapeHtml(doc.status)}</span>` : ""}
      </div>
    </header>

    <section class="title-row">
      <div>
        <h2>${escapeHtml(doc.title)}</h2>
        ${doc.subtitle ? `<p>${escapeHtml(doc.subtitle)}</p>` : ""}
      </div>
      ${
        doc.highlightAmount
          ? `<div class="amount-box">
              <span>${escapeHtml(doc.highlightAmount.label)}</span>
              <strong>${escapeHtml(doc.highlightAmount.value)}</strong>
              ${doc.highlightAmount.note ? `<small>${escapeHtml(doc.highlightAmount.note)}</small>` : ""}
            </div>`
          : ""
      }
    </section>

    ${metaHtml}
    ${tablesHtml}
    ${notesHtml}
    ${paymentHtml}
    ${sigHtml}

    <footer class="footer">
      <span>${escapeHtml(
        doc.disclaimer
          ? `${doc.disclaimer}${brand.address && !doc.disclaimer.includes(brand.address) ? ` · ${brand.address}` : ""}`
          : `Issued by ${brand.name}${brand.address ? ` · ${brand.address}` : ""}. Verify authenticity directly using published official contact details. Unposted draft entries are not final ledger postings.`,
      )}</span>
      <span style="white-space:nowrap;">${escapeHtml(doc.documentNo || doc.badge)}</span>
    </footer>
  </main>
</body>
</html>`;
}

/**
 * Open a branded printable view (with Print / Save as PDF toolbar).
 * Falls back to downloading a standalone printable .html file if the browser blocks pop-ups.
 */
export function openPrintableDocument(doc: PrintableDocument, autoPrint = false) {
  const html = buildPrintableHtml(doc);
  const w = window.open("", "_blank", "noopener,noreferrer");
  if (!w) {
    const blob = new Blob([html], { type: "text/html;charset=utf-8;" });
    triggerBlobDownload(blob, sanitizeFilename(doc.filename, "html"));
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  if (autoPrint) {
    setTimeout(() => {
      try {
        w.focus();
        w.print();
      } catch {
        // User can click the toolbar button inside the opened window.
      }
    }, 250);
  }
}

export function buildShareText(opts: {
  brand?: DocumentBrand;
  docLabel: string;
  documentNo?: string;
  lines: [string, string][];
  footerNote?: string;
}): string {
  const brand = opts.brand || defaultDocumentBrand;
  const header = `${brand.name} — ${opts.docLabel}${opts.documentNo ? ` (${opts.documentNo})` : ""}`;
  const detailLines = opts.lines
    .filter(([, v]) => v && v !== "—")
    .map(([k, v]) => `${k}: ${v}`);
  const contacts = [
    brand.address ? `Address: ${brand.address}` : "",
    uniqueEmails(brand.contacts || [], brand.email).length
      ? `Email: ${uniqueEmails(brand.contacts || [], brand.email).join(" / ")}`
      : "",
    uniquePhones(brand.contacts || [], brand.phone).length
      ? `Phone / WhatsApp: ${uniquePhones(brand.contacts || [], brand.phone).join(" / ")}`
      : "",
    brand.canonicalUrl ? `Web: ${brand.canonicalUrl}` : "",
  ].filter(Boolean);
  return [
    header,
    "----------------------------------------",
    ...detailLines,
    "",
    opts.footerNote ||
      "Note: Please attach the saved PDF/CSV copy if you need the full branded letterhead document. Never share PINs, passwords, OTPs, or full card details.",
    ...(contacts.length ? ["", ...contacts] : []),
  ].join("\n");
}

export function shareViaEmail(subject: string, body: string, recipientEmail = "") {
  const to = recipientEmail.trim();
  const href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  window.location.href = href;
}

export function shareViaWhatsApp(text: string, phoneDigits = "") {
  const digits = phoneDigits.replace(/\D/g, "");
  const href = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(href, "_blank", "noopener,noreferrer");
}

export function formatMoneyLabel(amount: unknown, currency?: unknown): string {
  if (amount === null || amount === undefined || amount === "") return "Not supplied";
  const n = Number(amount);
  const cur = String(currency || "USD").trim() || "USD";
  if (!Number.isFinite(n)) return `${cur} ${String(amount)}`;
  return `${cur} ${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Download structured UTF-8 JSON for backups, accounting APIs, or external audits. */
export function downloadJson(filenameBase: string, payload: unknown) {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
  triggerBlobDownload(blob, sanitizeFilename(filenameBase, "json"));
}

/** Download Tab-Separated Values (.tsv) compatible with banking portals & ERPs. */
export function downloadTsv(
  filenameBase: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][],
) {
  const cleanCell = (v: unknown) => {
    const s = String(v ?? "").replace(/[\t\r\n]+/g, " ").trim();
    return /^[=+\-@]/.test(s) ? `'${s}` : s;
  };
  const lines = [
    headers.map(cleanCell).join("\t"),
    ...rows.map((r) => r.map(cleanCell).join("\t")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
    type: "text/tab-separated-values;charset=utf-8;",
  });
  triggerBlobDownload(blob, sanitizeFilename(filenameBase, "tsv"));
}

/** Download standalone self-contained HTML report with embedded ASP letterhead styles. */
export function downloadHtmlDocument(doc: PrintableDocument) {
  const html = buildPrintableHtml(doc);
  const blob = new Blob([html], { type: "text/html;charset=utf-8;" });
  triggerBlobDownload(blob, sanitizeFilename(doc.filename, "html"));
}

/** Download structured XML (e.g. bank/statutory payroll archive). */
export function downloadXml(filenameBase: string, rootTag: string, rows: Record<string, unknown>[], meta?: Record<string, string>) {
  const esc = (v: unknown) =>
    String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  const tag = (k: string) => k.replace(/[^a-zA-Z0-9_-]/g, "_").replace(/^([^a-zA-Z_])/, "_$1");
  const metaXml = meta
    ? `  <meta>\n${Object.entries(meta)
        .map(([k, v]) => `    <${tag(k)}>${esc(v)}</${tag(k)}>`)
        .join("\n")}\n  </meta>\n`
    : "";
  const itemsXml = rows
    .map(
      (r) =>
        `  <record>\n${Object.entries(r)
          .map(([k, v]) => `    <${tag(k)}>${esc(v)}</${tag(k)}>`)
          .join("\n")}\n  </record>`,
    )
    .join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<${tag(rootTag)}>\n${metaXml}${itemsXml}\n</${tag(rootTag)}>\n`;
  const blob = new Blob([xml], { type: "application/xml;charset=utf-8;" });
  triggerBlobDownload(blob, sanitizeFilename(filenameBase, "xml"));
}

