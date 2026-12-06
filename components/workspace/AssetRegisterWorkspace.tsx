"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Download,
  Upload,
  Printer,
  FileSpreadsheet,
  FileCode2,
  Mail,
  MessageCircle,
  Edit3,
  Trash2,
  BookOpenCheck,
  Calculator,
  X,
  ArrowUpRight,
  Package,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { DocumentBrand } from "@/lib/documents/brand";
import {
  buildShareText,
  downloadCsv,
  downloadHtmlDocument,
  downloadJson,
  downloadTsv,
  downloadXlsx,
  openPrintableDocument,
  shareViaEmail,
  shareViaWhatsApp,
  type PrintableDocument,
} from "@/lib/documents/export";
import {
  ASSET_CSV_ALIASES,
  cleanNumericInput,
  mapCsvToObjects,
} from "@/lib/documents/csv-import";
import {
  fmtMoney,
  isNonCurrentAsset,
  roundHalfUp,
  translateAmount,
  type AccountRow,
} from "@/lib/accounting/engine";
import ModuleHeading from "./ModuleHeading";

type Row = Record<string, any>;

type Props = {
  role: string;
  isOwner: boolean;
  canEdit: boolean;
  canReadAccounting: boolean;
  brand: DocumentBrand;
  config: Row;
  accounts: AccountRow[];
  journals: Row[];
  assets: Row[];
  deprLogs: Row[];
  employees: Row[];
  error?: string | null;
};

const ASSET_CATEGORIES = [
  "Computer & IT Equipment",
  "Office Furniture & Fittings",
  "Office Equipment & Solar / Power Backup",
  "Motor Vehicles",
  "Software & Intangible Assets",
  "Land & Buildings / Leasehold",
  "Audio-Visual & Teaching Gear",
  "Consumables & Current Inventory",
  "Short-Term Deposits / Prepaid Assets",
  "Other Business Assets",
];

function calcMonthlyDepreciation(a: Row): number {
  if (a.status !== "active" || a.balance_class === "current" || a.depreciation_method === "none") return 0;
  const cost = Number(a.reporting_cost ?? a.purchase_cost ?? 0) || 0;
  const acc = Number(a.accumulated_depreciation || 0) || 0;
  const res = Number(a.residual_value || 0) || 0;
  const nbv = Math.max(0, roundHalfUp(cost - acc, 2));
  const rem = Math.max(0, roundHalfUp(nbv - res, 2));
  if (rem <= 0) return 0;
  if (a.depreciation_method === "straight_line") {
    const months = Number(a.useful_life_months || 0) || 0;
    if (months <= 0) return 0;
    return Math.min(rem, roundHalfUp(Math.max(0, cost - res) / months, 2));
  }
  if (a.depreciation_method === "reducing_balance") {
    const rate = Number(a.annual_depr_rate || 0) || 0;
    if (rate <= 0) return 0;
    return Math.min(rem, roundHalfUp((nbv * (rate / 100)) / 12, 2));
  }
  return 0;
}

function assetStatusBadge(s: string) {
  if (s === "active") return "badge";
  if (s === "fully_depreciated") return "badge blue";
  if (s === "under_maintenance") return "badge amber";
  if (s === "disposed" || s === "written_off") return "badge red";
  return "badge neutral";
}

function emptyAsset(defaultCurrency: string): Row {
  return {
    id: "",
    asset_code: "",
    asset_name: "",
    category: "Computer & IT Equipment",
    balance_class: "non_current",
    description: "",
    serial_number: "",
    tag_number: "",
    manufacturer_model: "",
    location: "55 Beeston Avenue, Mandara, Harare",
    custodian_employee_id: "",
    custodian_name: "",
    supplier_name: "",
    invoice_ref: "",
    acquisition_date: new Date().toISOString().slice(0, 10),
    in_service_date: new Date().toISOString().slice(0, 10),
    currency: defaultCurrency,
    exchange_rate: "1",
    fx_rate_quote: "tx_per_reporting",
    purchase_cost: "0",
    residual_value: "0",
    useful_life_months: "36",
    depreciation_method: "straight_line",
    annual_depr_rate: "33.33",
    opening_acc_depreciation: "0",
    accumulated_depreciation: "0",
    condition: "good",
    warranty_expiry: "",
    insurance_ref: "",
    status: "active",
    disposal_date: "",
    disposal_proceeds: "",
    disposal_notes: "",
    asset_account_id: "",
    acc_depr_account_id: "",
    depr_expense_account_id: "",
    notes: "",
  };
}

export default function AssetRegisterWorkspace({
  isOwner,
  canEdit,
  canReadAccounting,
  brand,
  config,
  accounts,
  journals,
  assets,
  deprLogs,
  employees,
  error,
}: Props) {
  const router = useRouter();
  const repCur = String(config.reporting_currency || "USD").toUpperCase();
  const txCurrencies: string[] = Array.isArray(config.transaction_currencies) && config.transaction_currencies.length
    ? config.transaction_currencies.map((c: string) => String(c).toUpperCase())
    : [repCur, "ZWG"];
  const stamp = new Date().toISOString().slice(0, 10);

  const [tab, setTab] = useState<"register" | "summary" | "import">("register");
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState<"all" | "non_current" | "current">("all");
  const [catFilter, setCatFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [errMsg, setErrMsg] = useState("");

  const [editAsset, setEditAsset] = useState<Row | null>(null);
  const [acqAsset, setAcqAsset] = useState<Row | null>(null);
  const [acqDrAcct, setAcqDrAcct] = useState("");
  const [acqCrAcct, setAcqCrAcct] = useState("");
  const [acqFxSource, setAcqFxSource] = useState("RBZ official daily interbank mid-rate");

  const [deprOpen, setDeprOpen] = useState(false);
  const [deprDate, setDeprDate] = useState(stamp);
  const [deprExpAcct, setDeprExpAcct] = useState("");
  const [deprAccAcct, setDeprAccAcct] = useState("");

  const [importText, setImportText] = useState("");

  const activeAccounts = useMemo(
    () =>
      accounts
        .filter((a) => a.is_active && a.is_reviewed)
        .sort((a, b) => a.account_code.localeCompare(b.account_code, undefined, { numeric: true })),
    [accounts],
  );
  const assetAccounts = useMemo(() => activeAccounts.filter((a) => a.classification === "asset"), [activeAccounts]);
  const nonCurrentAssetAccounts = useMemo(() => assetAccounts.filter((a) => isNonCurrentAsset(a)), [assetAccounts]);
  const expenseAccounts = useMemo(() => activeAccounts.filter((a) => a.classification === "expense"), [activeAccounts]);
  const journalMap = useMemo(() => new Map(journals.map((j) => [j.id, j])), [journals]);
  const assetMap = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (classFilter !== "all" && a.balance_class !== classFilter) return false;
      if (catFilter !== "all" && a.category !== catFilter) return false;
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (!q) return true;
      return [a.asset_code, a.asset_name, a.category, a.serial_number, a.tag_number, a.location, a.custodian_name, a.supplier_name]
        .some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [assets, search, classFilter, catFilter, statusFilter]);

  const activeSet = useMemo(
    () => assets.filter((a) => !["disposed", "written_off"].includes(String(a.status || ""))),
    [assets],
  );
  const totalCost = roundHalfUp(activeSet.reduce((s, a) => s + Number(a.reporting_cost || 0), 0), 2);
  const totalAccDepr = roundHalfUp(activeSet.reduce((s, a) => s + Number(a.accumulated_depreciation || 0), 0), 2);
  const totalNbv = roundHalfUp(Math.max(0, totalCost - totalAccDepr), 2);
  const nonCurrentNbv = roundHalfUp(
    activeSet
      .filter((a) => a.balance_class !== "current")
      .reduce((s, a) => s + Math.max(0, Number(a.reporting_cost || 0) - Number(a.accumulated_depreciation || 0)), 0),
    2,
  );
  const currentVal = roundHalfUp(
    activeSet
      .filter((a) => a.balance_class === "current")
      .reduce((s, a) => s + Math.max(0, Number(a.reporting_cost || 0) - Number(a.accumulated_depreciation || 0)), 0),
    2,
  );
  const estMonthlyDepr = roundHalfUp(activeSet.reduce((s, a) => s + calcMonthlyDepreciation(a), 0), 2);

  // Category roll-up (IAS 16 schedule)
  const categorySummary = useMemo(() => {
    const map = new Map<string, { category: string; balanceClass: string; count: number; cost: number; accDepr: number; nbv: number; monthly: number }>();
    for (const a of activeSet) {
      const key = `${a.balance_class}::${a.category}`;
      const cur = map.get(key) || {
        category: a.category,
        balanceClass: a.balance_class === "current" ? "Current" : "Non-Current",
        count: 0,
        cost: 0,
        accDepr: 0,
        nbv: 0,
        monthly: 0,
      };
      const c = Number(a.reporting_cost || 0);
      const d = Number(a.accumulated_depreciation || 0);
      cur.count += 1;
      cur.cost = roundHalfUp(cur.cost + c, 2);
      cur.accDepr = roundHalfUp(cur.accDepr + d, 2);
      cur.nbv = roundHalfUp(cur.nbv + Math.max(0, c - d), 2);
      cur.monthly = roundHalfUp(cur.monthly + calcMonthlyDepreciation(a), 2);
      map.set(key, cur);
    }
    return [...map.values()].sort((a, b) => a.balanceClass.localeCompare(b.balanceClass) || b.nbv - a.nbv);
  }, [activeSet]);

  async function runRpc(fn: string, params: Record<string, any>, successMsg: string) {
    setBusy(true);
    setErrMsg("");
    setStatusMsg("");
    try {
      const supabase = createClient();
      const { data, error: rpcErr } = await supabase.rpc(fn, params);
      if (rpcErr) {
        setErrMsg(rpcErr.message);
        return { ok: false, data: null };
      }
      setStatusMsg(successMsg);
      router.refresh();
      return { ok: true, data };
    } catch (e: any) {
      setErrMsg(e?.message || "Unexpected error.");
      return { ok: false, data: null };
    } finally {
      setBusy(false);
    }
  }

  function exportAssets(fmt: "pdf" | "csv" | "xlsx" | "tsv" | "json" | "html" | "email" | "whatsapp") {
    const base = `asp-asset-register-${stamp}`;
    const csvHeaders = [
      "asset_code", "asset_name", "category", "balance_class", "serial_number", "tag_number",
      "manufacturer_model", "location", "custodian_name", "supplier_name", "invoice_ref",
      "acquisition_date", "in_service_date", "currency", "exchange_rate", "purchase_cost",
      "reporting_cost", "residual_value", "useful_life_months", "depreciation_method",
      "annual_depr_rate", "accumulated_depreciation", "net_book_value", "est_monthly_depr",
      "last_depreciation_date", "condition", "warranty_expiry", "insurance_ref", "status", "notes",
    ];
    const csvRows = filteredAssets.map((a) => {
      const rc = Number(a.reporting_cost || 0);
      const ad = Number(a.accumulated_depreciation || 0);
      return [
        a.asset_code, a.asset_name, a.category, a.balance_class, a.serial_number || "", a.tag_number || "",
        a.manufacturer_model || "", a.location || "", a.custodian_name || "", a.supplier_name || "", a.invoice_ref || "",
        a.acquisition_date, a.in_service_date || "", a.currency, Number(a.exchange_rate || 1), Number(a.purchase_cost || 0),
        rc, Number(a.residual_value || 0), Number(a.useful_life_months || 0), a.depreciation_method,
        Number(a.annual_depr_rate || 0), ad, roundHalfUp(Math.max(0, rc - ad), 2), calcMonthlyDepreciation(a),
        a.last_depreciation_date || "", a.condition || "", a.warranty_expiry || "", a.insurance_ref || "", a.status, a.notes || "",
      ];
    });

    const catHeaders = ["Class", "Category", "Count", `Cost (${repCur})`, `Acc. Depr. (${repCur})`, `Net Book Value (${repCur})`, `Monthly Depr. (${repCur})`];
    const catRows = categorySummary.map((c) => [c.balanceClass, c.category, c.count, c.cost, c.accDepr, c.nbv, c.monthly]);

    const pdfDoc: PrintableDocument = {
      filename: base,
      badge: "ASSET REGISTER · IAS 16",
      title: `Business & Fixed Asset Register (${repCur})`,
      subtitle: `As at ${stamp} · ${filteredAssets.length} item(s) displayed · Non-Current & Current breakdown`,
      documentNo: `AST-${stamp}`,
      brand,
      meta: [
        { label: "Active Assets", value: String(activeSet.length) },
        { label: "Gross Cost", value: `${repCur} ${fmtMoney(totalCost)}` },
        { label: "Accum. Depreciation", value: `${repCur} ${fmtMoney(totalAccDepr)}` },
        { label: "Non-Current NBV", value: `${repCur} ${fmtMoney(nonCurrentNbv)}` },
        { label: "Current Asset Items", value: `${repCur} ${fmtMoney(currentVal)}` },
        { label: "Est. Monthly Depr.", value: `${repCur} ${fmtMoney(estMonthlyDepr)}` },
      ],
      highlightAmount: {
        label: "Total Net Book Value (Active Assets)",
        value: `${repCur} ${fmtMoney(totalNbv)}`,
        note: `Non-Current NBV ${repCur} ${fmtMoney(nonCurrentNbv)} + Current ${repCur} ${fmtMoney(currentVal)}`,
      },
      tables: [
        {
          caption: "1. Category Summary Schedule (IAS 16)",
          headers: catHeaders,
          rows: catRows,
          numericColumns: [2, 3, 4, 5, 6],
          totalsRow: ["", "TOTAL ACTIVE", String(activeSet.length), fmtMoney(totalCost), fmtMoney(totalAccDepr), fmtMoney(totalNbv), fmtMoney(estMonthlyDepr)],
        },
        {
          caption: `2. Detailed Asset Register (${filteredAssets.length} records)`,
          headers: ["Code", "Asset Name", "Class", "Category", "Serial / Tag", "Custodian & Location", "Acquired", `Cost (${repCur})`, "Acc. Depr.", `NBV (${repCur})`, "Status"],
          rows: filteredAssets.map((a) => {
            const rc = Number(a.reporting_cost || 0);
            const ad = Number(a.accumulated_depreciation || 0);
            return [
              a.asset_code,
              a.asset_name,
              a.balance_class === "current" ? "Current" : "Non-Current",
              a.category,
              [a.serial_number, a.tag_number].filter(Boolean).join(" / ") || "—",
              [a.custodian_name, a.location].filter(Boolean).join(" · ") || "—",
              a.acquisition_date,
              rc,
              ad,
              roundHalfUp(Math.max(0, rc - ad), 2),
              a.status,
            ];
          }),
          numericColumns: [7, 8, 9],
        },
      ],
      signatures: [
        { label: "Compiled By (Finance / Operations)", value: "________________________" },
        { label: "Verified By (Partner / Owner)", value: "________________________" },
        { label: "Physical Count Date", value: "________________________" },
      ],
    };

    if (fmt === "csv") downloadCsv(base, csvHeaders, csvRows);
    else if (fmt === "tsv") downloadTsv(base, csvHeaders, csvRows);
    else if (fmt === "json") downloadJson(base, { asOf: stamp, reportingCurrency: repCur, summary: { activeCount: activeSet.length, totalCost, totalAccDepr, totalNbv, nonCurrentNbv, currentVal, estMonthlyDepr }, categories: categorySummary, assets: filteredAssets });
    else if (fmt === "html") downloadHtmlDocument(pdfDoc);
    else if (fmt === "pdf") openPrintableDocument(pdfDoc);
    else if (fmt === "xlsx") {
      downloadXlsx(base, [
        {
          name: "Asset Register",
          title: `${brand.name} — Fixed & Business Asset Register (${repCur})`,
          subtitle: `As at ${stamp} · ${filteredAssets.length} records`,
          headers: csvHeaders,
          rows: csvRows,
          numericColumns: [14, 15, 16, 17, 18, 20, 21, 22, 23],
        },
        {
          name: "Category Summary",
          title: "IAS 16 Category Summary",
          subtitle: `As at ${stamp}`,
          headers: catHeaders,
          rows: catRows,
          totalsRow: ["", "TOTAL", activeSet.length, totalCost, totalAccDepr, totalNbv, estMonthlyDepr],
          numericColumns: [2, 3, 4, 5, 6],
        },
        {
          name: "Depreciation History",
          title: "Asset Depreciation Journal Log",
          subtitle: `Applied strictly when linked GL journal is posted`,
          headers: ["Period Date", "Asset Code", "Asset Name", "Journal", "Charge", "NBV Before", "NBV After", "Applied"],
          rows: deprLogs.map((l) => {
            const a = assetMap.get(l.asset_id);
            const j = journalMap.get(l.journal_id);
            return [l.period_date, a?.asset_code || "", a?.asset_name || "", j?.journal_no || "", Number(l.charge_amount || 0), Number(l.nbv_before || 0), Number(l.nbv_after || 0), l.applied ? "Posted" : "Draft / Pending"];
          }),
          numericColumns: [4, 5, 6],
        },
      ]);
    } else {
      const text = buildShareText({
        brand,
        docLabel: "Asset Register Summary",
        documentNo: `AST-${stamp}`,
        lines: [
          ["As At", stamp],
          ["Active Assets", String(activeSet.length)],
          ["Gross Cost", `${repCur} ${fmtMoney(totalCost)}`],
          ["Accumulated Depreciation", `${repCur} ${fmtMoney(totalAccDepr)}`],
          ["Non-Current NBV", `${repCur} ${fmtMoney(nonCurrentNbv)}`],
          ["Current Asset Items", `${repCur} ${fmtMoney(currentVal)}`],
          ["Total Net Book Value", `${repCur} ${fmtMoney(totalNbv)}`],
          ["Est. Monthly Depreciation", `${repCur} ${fmtMoney(estMonthlyDepr)}`],
        ],
      });
      if (fmt === "email") shareViaEmail(`${brand.name} — Asset Register (${stamp})`, text);
      else shareViaWhatsApp(text);
    }
  }

  function downloadTemplate() {
    downloadCsv(
      "asp-asset-register-import-template",
      [
        "asset_code", "asset_name", "category", "balance_class", "serial_number", "tag_number",
        "manufacturer_model", "location", "custodian_name", "supplier_name", "invoice_ref",
        "acquisition_date", "currency", "exchange_rate", "purchase_cost", "residual_value",
        "useful_life_months", "depreciation_method", "annual_depr_rate", "accumulated_depreciation",
        "condition", "warranty_expiry", "status", "notes",
      ],
      [
        [
          "", "ThinkPad T14 Laptop (Finance)", "Computer & IT Equipment", "non_current",
          "SN-PF3A9912", "TAG-001", "Lenovo ThinkPad T14 Gen 4", "55 Beeston Avenue, Mandara, Harare",
          "Accountant ASP", "TechHub Harare", "INV-2026-104", stamp, "USD", 1, 950, 100,
          36, "straight_line", 33.33, 0, "new", "", "active", "Sample row — replace before importing",
        ],
        [
          "", "5kVA Hybrid Solar Inverter & Lithium Battery", "Office Equipment & Solar / Power Backup", "non_current",
          "SN-SOL-8821", "TAG-002", "Sunsynk 5kVA + 5.12kWh", "55 Beeston Avenue, Mandara, Harare",
          "Pardon Shumba", "SolarZW", "INV-2026-088", stamp, "USD", 1, 1850, 150,
          60, "straight_line", 20, 0, "new", "", "active", "Sample row — replace before importing",
        ],
      ],
    );
  }

  const parsedImport = useMemo(() => {
    if (!importText.trim()) return [];
    const { objects } = mapCsvToObjects(importText, ASSET_CSV_ALIASES);
    return objects.map((o) => {
      const c: Row = { ...o };
      for (const k of ["exchange_rate", "purchase_cost", "reporting_cost", "residual_value", "useful_life_months", "annual_depr_rate", "opening_acc_depreciation", "accumulated_depreciation"]) {
        if (k in c) c[k] = cleanNumericInput(c[k]);
      }
      if (c.balance_class) {
        const s = String(c.balance_class).toLowerCase().replace(/[\s-]+/g, "_");
        c.balance_class = s === "current" ? "current" : "non_current";
      }
      if (c.depreciation_method) {
        const m = String(c.depreciation_method).toLowerCase().replace(/[\s-]+/g, "_");
        c.depreciation_method = m.includes("reduc") ? "reducing_balance" : m === "none" ? "none" : "straight_line";
      }
      return c;
    });
  }, [importText]);

  const editPreview = (() => {
    if (!editAsset) return null;
    const cost = Number(editAsset.purchase_cost || 0) || 0;
    const rate = Number(editAsset.exchange_rate || 1) || 1;
    const repCost = translateAmount(cost, editAsset.currency || repCur, repCur, rate, editAsset.fx_rate_quote || "tx_per_reporting", 2);
    const acc = Math.min(repCost, Math.max(0, Number(editAsset.accumulated_depreciation || 0) || 0));
    const nbv = roundHalfUp(Math.max(0, repCost - acc), 2);
    const monthly = calcMonthlyDepreciation({ ...editAsset, reporting_cost: repCost, accumulated_depreciation: acc });
    return { repCost, acc, nbv, monthly };
  })();

  return (
    <>
      <div className="page-heading">
        <ModuleHeading
          section="ASSET REGISTER (IAS 16 / IAS 38)"
          title="Non-Current & Current Business Asset Register."
          description="Track every laptop, office fixture, solar unit, vehicle, and software licence; link employee custodians; import & export cleanly in CSV and PDF (plus .xlsx & JSON); and draft acquisition & monthly depreciation journals into the General Ledger."
        />
        <div className="heading-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {canReadAccounting && (
            <button
              type="button"
              className="exec-button ghost"
              onClick={() => {
                const pick = (list: AccountRow[], rx: RegExp) => list.find((a) => rx.test(a.account_name.toLowerCase()))?.id || list[0]?.id || "";
                setDeprExpAcct(pick(expenseAccounts, /depreciation/));
                setDeprAccAcct(pick(nonCurrentAssetAccounts, /accumulated depreciation/));
                setDeprDate(stamp);
                setDeprOpen(true);
              }}
            >
              <Calculator size={14} /> Run Monthly Depreciation
            </button>
          )}
          {canEdit && (
            <button type="button" className="exec-button primary" onClick={() => setEditAsset(emptyAsset(repCur))}>
              <Plus size={14} /> Add Asset
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="stat-grid" style={{ marginBottom: 16 }}>
        {[
          { label: "Active Assets", value: String(activeSet.length), note: `${assets.length} total incl. disposed` },
          { label: `Gross Cost (${repCur})`, value: `${repCur} ${fmtMoney(totalCost)}`, note: `Accum. Depr: ${fmtMoney(totalAccDepr)}` },
          { label: "Non-Current NBV", value: `${repCur} ${fmtMoney(nonCurrentNbv)}`, note: "Long-term fixed & intangible" },
          { label: "Current Asset Items", value: `${repCur} ${fmtMoney(currentVal)}`, note: `Est. monthly depr: ${fmtMoney(estMonthlyDepr)}` },
        ].map((k) => (
          <div className="stat-card" key={k.label}>
            <div className="stat-top"><span>{k.label}</span></div>
            <div className="stat-value" style={{ fontSize: 22, marginTop: 10 }}>{k.value}</div>
            <div className="stat-bottom">{k.note}</div>
          </div>
        ))}
      </div>

      {/* Navigation Tabs & Quick Export Strip */}
      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-body" style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            <button type="button" className={`table-tab ${tab === "register" ? "selected" : ""}`} onClick={() => setTab("register")}>
              Asset Register ({assets.length})
            </button>
            <button type="button" className={`table-tab ${tab === "summary" ? "selected" : ""}`} onClick={() => setTab("summary")}>
              Category Summary &amp; Depreciation Log
            </button>
            {canEdit && (
              <button type="button" className={`table-tab ${tab === "import" ? "selected" : ""}`} onClick={() => setTab("import")}>
                CSV Import / Template
              </button>
            )}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportAssets("pdf")}><Printer size={12} /> PDF</button>
            <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportAssets("csv")}><Download size={12} /> CSV</button>
            <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportAssets("xlsx")}><FileSpreadsheet size={12} /> Excel (.xlsx)</button>
            <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportAssets("tsv")}><Download size={12} /> TSV</button>
            <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportAssets("json")}><FileCode2 size={12} /> JSON</button>
            <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportAssets("html")}><Download size={12} /> HTML</button>
            <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportAssets("email")}><Mail size={12} /></button>
            <button type="button" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }} onClick={() => exportAssets("whatsapp")}><MessageCircle size={12} /></button>
            <Link href="/finance/balance-sheet" className="exec-button ghost" style={{ padding: "5px 9px", fontSize: 11 }}>Balance Sheet <ArrowUpRight size={11} /></Link>
          </div>
        </div>
      </div>

      {error && <p className="error-note" role="alert">{error}</p>}
      {errMsg && <p className="error-note" role="alert">{errMsg}</p>}
      {statusMsg && <p className="governance-success" role="status">{statusMsg}</p>}

      {/* ===================== TAB 1: ASSET REGISTER TABLE ===================== */}
      {tab === "register" && (
        <section className="panel">
          <div className="panel-body" style={{ display: "flex", gap: 8, flexWrap: "wrap", borderBottom: "1px solid #1e2d3b" }}>
            <input
              type="search"
              className="workspace-input"
              placeholder="Search code, name, serial, tag, custodian, location..."
              style={{ minWidth: 220, flex: 1 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select className="workspace-input" style={{ width: 155 }} value={classFilter} onChange={(e) => setClassFilter(e.target.value as any)}>
              <option value="all">All BS classes</option>
              <option value="non_current">Non-Current (&gt;12m)</option>
              <option value="current">Current (≤12m)</option>
            </select>
            <select className="workspace-input" style={{ width: 210 }} value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
              <option value="all">All categories</option>
              {[...new Set([...ASSET_CATEGORIES, ...assets.map((a) => a.category).filter(Boolean)])].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select className="workspace-input" style={{ width: 165 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="under_maintenance">Under Maintenance</option>
              <option value="fully_depreciated">Fully Depreciated</option>
              <option value="disposed">Disposed</option>
              <option value="written_off">Written Off</option>
            </select>
          </div>

          <div className="table-overflow">
            <table className="exec-table">
              <thead>
                <tr>
                  <th>CODE</th><th>ASSET</th><th>CLASS</th><th>SERIAL / LOCATION</th><th>CUSTODIAN</th>
                  <th>ACQUIRED</th><th>COST ({repCur})</th><th>ACC. DEPR.</th><th>NBV ({repCur})</th>
                  <th>MO. DEPR.</th><th>STATUS</th><th>GL</th><th>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {filteredAssets.map((a) => {
                  const rc = Number(a.reporting_cost || 0);
                  const ad = Number(a.accumulated_depreciation || 0);
                  const nbv = roundHalfUp(Math.max(0, rc - ad), 2);
                  const mo = calcMonthlyDepreciation(a);
                  const acqJ = a.acquisition_journal_id ? journalMap.get(a.acquisition_journal_id) : null;
                  return (
                    <tr key={a.id}>
                      <td className="table-id">{a.asset_code}</td>
                      <td style={{ whiteSpace: "normal", minWidth: 160 }}>
                        <strong>{a.asset_name}</strong>
                        <small style={{ display: "block", color: "#8b98a9" }}>{a.category}{a.manufacturer_model ? ` · ${a.manufacturer_model}` : ""}</small>
                      </td>
                      <td>
                        <span className={`badge ${a.balance_class === "current" ? "" : "blue"}`}>
                          {a.balance_class === "current" ? "Current" : "Non-Current"}
                        </span>
                      </td>
                      <td style={{ fontSize: 11 }}>
                        <div>{a.serial_number || a.tag_number || "—"}</div>
                        <div style={{ color: "#8b98a9" }}>{a.location || "—"}</div>
                      </td>
                      <td style={{ fontSize: 12 }}>{a.custodian_name || "Unassigned"}</td>
                      <td>{a.acquisition_date}</td>
                      <td>
                        {fmtMoney(rc)}
                        {a.currency !== repCur && <small style={{ display: "block", color: "#8b98a9" }}>{a.currency} {fmtMoney(Number(a.purchase_cost || 0))}</small>}
                      </td>
                      <td>{fmtMoney(ad)}</td>
                      <td><strong style={{ color: "#9dd8c6" }}>{fmtMoney(nbv)}</strong></td>
                      <td>{mo > 0 ? fmtMoney(mo) : "—"}</td>
                      <td><span className={assetStatusBadge(a.status)}>{String(a.status).replace(/_/g, " ")}</span></td>
                      <td style={{ fontSize: 11 }}>
                        {acqJ ? <span className="badge neutral">{acqJ.status}</span> : <span style={{ color: "#8b98a9" }}>Unposted</span>}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 4 }}>
                          {canEdit && (
                            <button type="button" className="exec-button ghost" style={{ padding: "4px 7px", fontSize: 10 }} onClick={() => setEditAsset({ ...a })}>
                              <Edit3 size={11} />
                            </button>
                          )}
                          {canReadAccounting && (!acqJ || acqJ.status === "cancelled") && Number(a.purchase_cost || 0) > 0 && (
                            <button
                              type="button"
                              className="exec-button ghost"
                              style={{ padding: "4px 7px", fontSize: 10 }}
                              title="Draft GL acquisition journal"
                              onClick={() => {
                                setAcqAsset(a);
                                setAcqDrAcct(a.asset_account_id || nonCurrentAssetAccounts[0]?.id || assetAccounts[0]?.id || "");
                                setAcqCrAcct("");
                              }}
                            >
                              <BookOpenCheck size={11} /> GL
                            </button>
                          )}
                          {isOwner && (
                            <button
                              type="button"
                              className="exec-button ghost"
                              style={{ padding: "4px 7px", fontSize: 10 }}
                              disabled={busy}
                              onClick={() => {
                                if (window.confirm(`Delete asset ${a.asset_code} (${a.asset_name})?`)) {
                                  void runRpc("workspace_delete_fixed_asset", { p_asset_id: a.id }, `Deleted ${a.asset_code}.`);
                                }
                              }}
                            >
                              <Trash2 size={11} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!filteredAssets.length && (
                  <tr>
                    <td colSpan={13}>
                      <div className="empty-state">
                        <Package size={22} style={{ margin: "0 auto 8px", opacity: 0.7 }} />
                        <h3>No assets recorded yet</h3>
                        <p>Add laptops, furniture, solar equipment, vehicles, or software licences manually — or bulk-import a spreadsheet under <strong>CSV Import / Template</strong>.</p>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ===================== TAB 2: CATEGORY SUMMARY & DEPRECIATION LOG ===================== */}
      {tab === "summary" && (
        <div style={{ display: "grid", gap: 18 }}>
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>IAS 16 Category Summary (Active Assets · {repCur})</h2>
                <p>Grouped by Balance Sheet classification (Non-Current vs Current) and asset class</p>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>CLASS</th><th>CATEGORY</th><th>ITEMS</th><th>GROSS COST ({repCur})</th><th>ACCUM. DEPR.</th><th>NET BOOK VALUE ({repCur})</th><th>EST. MONTHLY DEPR.</th></tr>
                </thead>
                <tbody>
                  {categorySummary.map((c) => (
                    <tr key={`${c.balanceClass}-${c.category}`}>
                      <td><span className={`badge ${c.balanceClass === "Current" ? "" : "blue"}`}>{c.balanceClass}</span></td>
                      <td><strong>{c.category}</strong></td>
                      <td>{c.count}</td>
                      <td>{fmtMoney(c.cost)}</td>
                      <td>{fmtMoney(c.accDepr)}</td>
                      <td><strong>{fmtMoney(c.nbv)}</strong></td>
                      <td>{fmtMoney(c.monthly)}</td>
                    </tr>
                  ))}
                  <tr style={{ background: "#182834" }}>
                    <td colSpan={2}><strong>TOTAL ACTIVE ASSETS</strong></td>
                    <td><strong>{activeSet.length}</strong></td>
                    <td><strong>{fmtMoney(totalCost)}</strong></td>
                    <td><strong>{fmtMoney(totalAccDepr)}</strong></td>
                    <td><strong>{repCur} {fmtMoney(totalNbv)}</strong></td>
                    <td><strong>{fmtMoney(estMonthlyDepr)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Depreciation Journal History ({deprLogs.length} lines)</h2>
                <p>Accumulated depreciation updates automatically once the linked journal is executed under Accounting Controls</p>
              </div>
              <Link href="/finance/accounting" className="exec-button ghost">Open Accounting Controls →</Link>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>PERIOD</th><th>ASSET</th><th>JOURNAL</th><th>CHARGE ({repCur})</th><th>NBV BEFORE</th><th>NBV AFTER</th><th>APPLIED</th></tr>
                </thead>
                <tbody>
                  {deprLogs.map((l) => {
                    const a = assetMap.get(l.asset_id);
                    const j = journalMap.get(l.journal_id);
                    return (
                      <tr key={l.id}>
                        <td>{l.period_date}</td>
                        <td><span className="table-id">{a?.asset_code}</span> {a?.asset_name}</td>
                        <td className="table-id">{j?.journal_no || "—"}</td>
                        <td>{fmtMoney(Number(l.charge_amount || 0))}</td>
                        <td>{fmtMoney(Number(l.nbv_before || 0))}</td>
                        <td>{fmtMoney(Number(l.nbv_after || 0))}</td>
                        <td><span className={`badge ${l.applied ? "" : "amber"}`}>{l.applied ? "Applied (Posted)" : "Pending GL Post"}</span></td>
                      </tr>
                    );
                  })}
                  {!deprLogs.length && (
                    <tr><td colSpan={7} style={{ color: "#8b98a9", fontSize: 12 }}>No depreciation runs drafted yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ===================== TAB 3: CSV IMPORT ===================== */}
      {tab === "import" && canEdit && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Import Assets from CSV / TSV</h2>
              <p>Upload a spreadsheet export (<code>.csv</code> / <code>.tsv</code>) or paste rows below. Existing assets are matched &amp; updated by <code>asset_code</code>; blank codes auto-generate <code>ASP-AST-YYYY-NNNN</code>.</p>
            </div>
            <button type="button" className="exec-button ghost" onClick={downloadTemplate}>
              <Download size={12} /> Download CSV Template
            </button>
          </div>
          <div className="panel-body" style={{ display: "grid", gap: 12 }}>
            <input
              type="file"
              accept=".csv,.tsv,.txt,text/csv"
              className="workspace-input"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setImportText(await f.text());
              }}
            />
            <textarea
              rows={6}
              className="workspace-input"
              placeholder="Or paste CSV / Excel tab-separated asset rows here (header row first)..."
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
            />
            {parsedImport.length > 0 && (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                  <span className="badge blue">Ready to import {parsedImport.length} asset row(s)</span>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button type="button" className="exec-button ghost" onClick={() => setImportText("")}>Clear</button>
                    <button
                      type="button"
                      className="exec-button primary"
                      disabled={busy}
                      onClick={async () => {
                        const res = await runRpc("workspace_import_fixed_assets", { p_rows: parsedImport }, "Asset import complete.");
                        if (res.ok && res.data) {
                          setStatusMsg(`Asset Register import: ${res.data.inserted} inserted, ${res.data.updated} updated, ${res.data.skipped} skipped.`);
                          setImportText("");
                          setTab("register");
                        }
                      }}
                    >
                      <Upload size={13} /> Import {parsedImport.length} Asset(s)
                    </button>
                  </div>
                </div>
                <div className="table-overflow">
                  <table className="exec-table">
                    <thead>
                      <tr><th>CODE</th><th>ASSET NAME</th><th>CLASS</th><th>CATEGORY</th><th>COST</th><th>LIFE (MO)</th><th>METHOD</th></tr>
                    </thead>
                    <tbody>
                      {parsedImport.slice(0, 15).map((r, i) => (
                        <tr key={i}>
                          <td className="table-id">{r.asset_code || "(auto)"}</td>
                          <td>{r.asset_name || "⚠ missing"}</td>
                          <td>{r.balance_class || "non_current"}</td>
                          <td>{r.category || "Computer & IT Equipment"}</td>
                          <td>{r.currency || repCur} {r.purchase_cost || 0}</td>
                          <td>{r.useful_life_months || 36}</td>
                          <td>{r.depreciation_method || "straight_line"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* ===================== MODAL: ADD / EDIT ASSET ===================== */}
      {editAsset && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(5,10,16,0.78)", zIndex: 90, display: "flex", justifyContent: "center", alignItems: "flex-start", overflowY: "auto", padding: "24px 12px" }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await runRpc(
                "workspace_save_fixed_asset",
                { p_values: editAsset },
                editAsset.id ? `Updated asset ${editAsset.asset_code}.` : `Added ${editAsset.asset_name} to the Asset Register.`,
              );
              if (res.ok) setEditAsset(null);
            }}
            className="panel"
            style={{ width: "min(860px, 100%)", margin: "auto", background: "#0d1620", border: "1px solid #26394c" }}
          >
            <div className="panel-header">
              <div>
                <h2>{editAsset.id ? `Edit Asset — ${editAsset.asset_code}` : "Add Business Asset"}</h2>
                <p>Auto-assigns sequential <code>ASP-AST-YYYY-NNNN</code> if Asset Code is left blank</p>
              </div>
              <button type="button" className="exec-button ghost" onClick={() => setEditAsset(null)}><X size={14} /></button>
            </div>
            <div className="panel-body" style={{ display: "grid", gap: 16 }}>
              {editPreview && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, padding: 10, background: "#11202e", borderRadius: 8, fontSize: 12 }}>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Cost ({repCur})</small><strong>{repCur} {fmtMoney(editPreview.repCost)}</strong></div>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Accum. Depr.</small><strong>{repCur} {fmtMoney(editPreview.acc)}</strong></div>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Net Book Value</small><strong style={{ color: "#9dd8c6" }}>{repCur} {fmtMoney(editPreview.nbv)}</strong></div>
                  <div><small style={{ color: "#8b98a9", display: "block" }}>Est. Monthly Depr.</small><strong>{repCur} {fmtMoney(editPreview.monthly)}</strong></div>
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>
                <label style={{ fontSize: 11 }}>Asset Name *<input required className="workspace-input" value={editAsset.asset_name || ""} onChange={(e) => setEditAsset({ ...editAsset, asset_name: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Asset Code (auto if blank)<input className="workspace-input" placeholder="ASP-AST-2026-0001" value={editAsset.asset_code || ""} onChange={(e) => setEditAsset({ ...editAsset, asset_code: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Balance Sheet Class *
                  <select className="workspace-input" value={editAsset.balance_class || "non_current"} onChange={(e) => setEditAsset({ ...editAsset, balance_class: e.target.value })}>
                    <option value="non_current">Non-Current Asset (&gt; 12 months)</option>
                    <option value="current">Current Asset (≤ 12 months)</option>
                  </select>
                </label>
                <label style={{ fontSize: 11 }}>Category *
                  <input list="asp-asset-cats" className="workspace-input" value={editAsset.category || ""} onChange={(e) => setEditAsset({ ...editAsset, category: e.target.value })} />
                  <datalist id="asp-asset-cats">{ASSET_CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
                </label>
                <label style={{ fontSize: 11 }}>Serial Number / VIN<input className="workspace-input" value={editAsset.serial_number || ""} onChange={(e) => setEditAsset({ ...editAsset, serial_number: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Physical Tag / Barcode<input className="workspace-input" value={editAsset.tag_number || ""} onChange={(e) => setEditAsset({ ...editAsset, tag_number: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Make / Model<input className="workspace-input" value={editAsset.manufacturer_model || ""} onChange={(e) => setEditAsset({ ...editAsset, manufacturer_model: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Location<input className="workspace-input" value={editAsset.location || ""} onChange={(e) => setEditAsset({ ...editAsset, location: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Custodian (Employee Register)
                  <select
                    className="workspace-input"
                    value={editAsset.custodian_employee_id || ""}
                    onChange={(e) => {
                      const emp = employees.find((x) => x.id === e.target.value);
                      setEditAsset({ ...editAsset, custodian_employee_id: e.target.value, custodian_name: emp ? emp.full_name : editAsset.custodian_name });
                    }}
                  >
                    <option value="">— Custom / unassigned —</option>
                    {employees.map((x) => <option key={x.id} value={x.id}>{x.employee_code} · {x.full_name}</option>)}
                  </select>
                </label>
                <label style={{ fontSize: 11 }}>Custodian Name<input className="workspace-input" value={editAsset.custodian_name || ""} onChange={(e) => setEditAsset({ ...editAsset, custodian_name: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Supplier / Vendor<input className="workspace-input" value={editAsset.supplier_name || ""} onChange={(e) => setEditAsset({ ...editAsset, supplier_name: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Invoice / Receipt Ref<input className="workspace-input" value={editAsset.invoice_ref || ""} onChange={(e) => setEditAsset({ ...editAsset, invoice_ref: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Acquisition Date *<input required type="date" className="workspace-input" value={editAsset.acquisition_date || ""} onChange={(e) => setEditAsset({ ...editAsset, acquisition_date: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>In-Service Date<input type="date" className="workspace-input" value={editAsset.in_service_date || ""} onChange={(e) => setEditAsset({ ...editAsset, in_service_date: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Currency
                  <select className="workspace-input" value={editAsset.currency || repCur} onChange={(e) => setEditAsset({ ...editAsset, currency: e.target.value })}>
                    {[...new Set([...txCurrencies, "USD", "ZWG", "ZAR", "GBP", "EUR"])].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                {editAsset.currency !== repCur && (
                  <label style={{ fontSize: 11 }}>FX Spot Rate (1 {repCur} = X {editAsset.currency})<input type="number" step="0.000001" min="0.000001" className="workspace-input" value={editAsset.exchange_rate ?? 1} onChange={(e) => setEditAsset({ ...editAsset, exchange_rate: e.target.value })} /></label>
                )}
                <label style={{ fontSize: 11 }}>Purchase Cost ({editAsset.currency}) *<input required type="number" step="0.01" min="0" className="workspace-input" value={editAsset.purchase_cost ?? 0} onChange={(e) => setEditAsset({ ...editAsset, purchase_cost: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Residual / Salvage ({repCur})<input type="number" step="0.01" min="0" className="workspace-input" value={editAsset.residual_value ?? 0} onChange={(e) => setEditAsset({ ...editAsset, residual_value: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Depreciation Method
                  <select className="workspace-input" value={editAsset.depreciation_method || "straight_line"} onChange={(e) => setEditAsset({ ...editAsset, depreciation_method: e.target.value })}>
                    <option value="straight_line">Straight-Line (Cost−Residual ÷ Months)</option>
                    <option value="reducing_balance">Reducing Balance (% p.a. on NBV)</option>
                    <option value="none">None (Non-depreciable / Land / Current)</option>
                  </select>
                </label>
                <label style={{ fontSize: 11 }}>Useful Life (Months)<input type="number" min="0" max="1200" className="workspace-input" value={editAsset.useful_life_months ?? 36} onChange={(e) => setEditAsset({ ...editAsset, useful_life_months: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Annual Rate (% for Red. Bal.)<input type="number" step="0.01" min="0" max="100" className="workspace-input" value={editAsset.annual_depr_rate ?? 0} onChange={(e) => setEditAsset({ ...editAsset, annual_depr_rate: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Accum. Depr. ({repCur})<input type="number" step="0.01" min="0" className="workspace-input" value={editAsset.accumulated_depreciation ?? 0} onChange={(e) => setEditAsset({ ...editAsset, accumulated_depreciation: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Physical Condition
                  <select className="workspace-input" value={editAsset.condition || "good"} onChange={(e) => setEditAsset({ ...editAsset, condition: e.target.value })}>
                    <option value="new">New</option>
                    <option value="good">Good</option>
                    <option value="fair">Fair</option>
                    <option value="poor">Poor</option>
                    <option value="damaged">Damaged</option>
                  </select>
                </label>
                <label style={{ fontSize: 11 }}>Status
                  <select className="workspace-input" value={editAsset.status || "active"} onChange={(e) => setEditAsset({ ...editAsset, status: e.target.value })}>
                    <option value="active">Active</option>
                    <option value="under_maintenance">Under Maintenance</option>
                    <option value="fully_depreciated">Fully Depreciated</option>
                    <option value="disposed">Disposed</option>
                    <option value="written_off">Written Off</option>
                  </select>
                </label>
                <label style={{ fontSize: 11 }}>Warranty Expiry<input type="date" className="workspace-input" value={editAsset.warranty_expiry || ""} onChange={(e) => setEditAsset({ ...editAsset, warranty_expiry: e.target.value })} /></label>
                <label style={{ fontSize: 11 }}>Insurance Policy Ref<input className="workspace-input" value={editAsset.insurance_ref || ""} onChange={(e) => setEditAsset({ ...editAsset, insurance_ref: e.target.value })} /></label>
                {canReadAccounting && (
                  <>
                    <label style={{ fontSize: 11 }}>GL Asset Account
                      <select className="workspace-input" value={editAsset.asset_account_id || ""} onChange={(e) => setEditAsset({ ...editAsset, asset_account_id: e.target.value })}>
                        <option value="">Default / pick on post</option>
                        {assetAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                      </select>
                    </label>
                    <label style={{ fontSize: 11 }}>GL Accum. Depr. Account
                      <select className="workspace-input" value={editAsset.acc_depr_account_id || ""} onChange={(e) => setEditAsset({ ...editAsset, acc_depr_account_id: e.target.value })}>
                        <option value="">Default / pick on run</option>
                        {assetAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                      </select>
                    </label>
                    <label style={{ fontSize: 11 }}>GL Depr. Expense Account
                      <select className="workspace-input" value={editAsset.depr_expense_account_id || ""} onChange={(e) => setEditAsset({ ...editAsset, depr_expense_account_id: e.target.value })}>
                        <option value="">Default / pick on run</option>
                        {expenseAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                      </select>
                    </label>
                  </>
                )}
                <label style={{ fontSize: 11, gridColumn: "1 / -1" }}>Notes / Specifications<textarea rows={2} className="workspace-input" value={editAsset.notes || ""} onChange={(e) => setEditAsset({ ...editAsset, notes: e.target.value })} /></label>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="exec-button ghost" onClick={() => setEditAsset(null)}>Cancel</button>
                <button type="submit" className="exec-button primary" disabled={busy}>{busy ? "Saving..." : "Save Asset"}</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ===================== MODAL: POST ACQUISITION JOURNAL ===================== */}
      {acqAsset && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(5,10,16,0.78)", zIndex: 90, display: "flex", justifyContent: "center", alignItems: "center", padding: 14 }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await runRpc(
                "prepare_asset_acquisition_journal",
                {
                  p_asset_id: acqAsset.id,
                  p_asset_account_id: acqDrAcct,
                  p_credit_account_id: acqCrAcct,
                  p_fx: { exchange_rate: acqAsset.exchange_rate, fx_rate_quote: acqAsset.fx_rate_quote, fx_rate_source: acqFxSource },
                },
                `Drafted GL acquisition journal for ${acqAsset.asset_code}. Approve & execute it under Accounting Controls.`,
              );
              if (res.ok) setAcqAsset(null);
            }}
            className="panel"
            style={{ width: "min(500px, 100%)", background: "#0d1620", border: "1px solid #26394c" }}
          >
            <div className="panel-header">
              <div>
                <h2>Draft Acquisition Journal — {acqAsset.asset_code}</h2>
                <p>{acqAsset.asset_name} · {acqAsset.currency} {fmtMoney(Number(acqAsset.purchase_cost || 0))}</p>
              </div>
              <button type="button" className="exec-button ghost" onClick={() => setAcqAsset(null)}><X size={14} /></button>
            </div>
            <div className="panel-body" style={{ display: "grid", gap: 12 }}>
              <label style={{ fontSize: 12 }}>Debit: Asset Account *
                <select required className="workspace-input" value={acqDrAcct} onChange={(e) => setAcqDrAcct(e.target.value)}>
                  <option value="">-- Select Asset Account --</option>
                  {assetAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12 }}>Credit: Funding Source (Bank / Cash / Payable / Partner Capital) *
                <select required className="workspace-input" value={acqCrAcct} onChange={(e) => setAcqCrAcct(e.target.value)}>
                  <option value="">-- Select Credit Account --</option>
                  {activeAccounts.filter((a) => ["asset", "liability", "equity"].includes(a.classification)).map((a) => (
                    <option key={a.id} value={a.id}>{a.account_code} · {a.account_name} ({a.classification})</option>
                  ))}
                </select>
              </label>
              {acqAsset.currency !== repCur && (
                <label style={{ fontSize: 12 }}>FX Rate Source (IAS 21)
                  <input required className="workspace-input" value={acqFxSource} onChange={(e) => setAcqFxSource(e.target.value)} />
                </label>
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="exec-button ghost" onClick={() => setAcqAsset(null)}>Cancel</button>
                <button type="submit" className="exec-button primary" disabled={busy || !acqDrAcct || !acqCrAcct}>{busy ? "Drafting..." : "Create Draft Journal"}</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ===================== MODAL: RUN MONTHLY DEPRECIATION ===================== */}
      {deprOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" style={{ position: "fixed", inset: 0, background: "rgba(5,10,16,0.78)", zIndex: 90, display: "flex", justifyContent: "center", alignItems: "center", padding: 14 }}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const res = await runRpc(
                "prepare_asset_depreciation_journal",
                { p_period_date: deprDate, p_depr_expense_account_id: deprExpAcct, p_acc_depr_account_id: deprAccAcct },
                "Drafted monthly depreciation journal.",
              );
              if (res.ok && res.data) {
                setStatusMsg(`Drafted IAS 16 depreciation journal for ${res.data.asset_count} asset(s): ${res.data.currency} ${fmtMoney(Number(res.data.total_charge || 0))}. Execute it in Accounting Controls to update accumulated depreciation.`);
                setDeprOpen(false);
              }
            }}
            className="panel"
            style={{ width: "min(520px, 100%)", background: "#0d1620", border: "1px solid #26394c" }}
          >
            <div className="panel-header">
              <div>
                <h2>Run Monthly IAS 16 Depreciation</h2>
                <p>Calculates monthly charge across active Non-Current depreciable assets (never below residual value)</p>
              </div>
              <button type="button" className="exec-button ghost" onClick={() => setDeprOpen(false)}><X size={14} /></button>
            </div>
            <div className="panel-body" style={{ display: "grid", gap: 12 }}>
              <label style={{ fontSize: 12 }}>Depreciation Period End Date *
                <input required type="date" className="workspace-input" value={deprDate} onChange={(e) => setDeprDate(e.target.value)} />
              </label>
              <label style={{ fontSize: 12 }}>Default Debit: Depreciation Expense *
                <select required className="workspace-input" value={deprExpAcct} onChange={(e) => setDeprExpAcct(e.target.value)}>
                  <option value="">-- Select Expense Account (e.g. 6100) --</option>
                  {expenseAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12 }}>Default Credit: Accumulated Depreciation *
                <select required className="workspace-input" value={deprAccAcct} onChange={(e) => setDeprAccAcct(e.target.value)}>
                  <option value="">-- Select Contra-Asset (e.g. 1023 / 1590) --</option>
                  {assetAccounts.map((a) => <option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}
                </select>
              </label>
              <p style={{ fontSize: 11, color: "#8b98a9" }}>
                Est. monthly charge across all active depreciable assets: <strong>{repCur} {fmtMoney(estMonthlyDepr)}</strong>. Assets already depreciated in that month are automatically skipped.
              </p>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button type="button" className="exec-button ghost" onClick={() => setDeprOpen(false)}>Cancel</button>
                <button type="submit" className="exec-button primary" disabled={busy || !deprExpAcct || !deprAccAcct}>{busy ? "Drafting..." : "Draft Depreciation Journal"}</button>
              </div>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
