"use client";
import type { Field } from "@/lib/management/registry";
import CustomerField from "./CustomerField";
import type { FinanceCustomer } from "@/lib/management/customer";
import type { AccountRow } from "@/lib/accounting/engine";

const INTEGER_KEYS = new Set(["sort_order", "required_approvals", "quote_validity_days"]);
const CLASS_ORDER = ["asset", "liability", "equity", "revenue", "expense"] as const;

export default function Fields({
  fields,
  values,
  onChange,
  disabled = false,
  accounts = [],
  customers = [],
  onCustomerChange,
}: {
  fields: Field[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  disabled?: boolean;
  accounts?: AccountRow[];
  customers?: FinanceCustomer[];
  onCustomerChange?: (id: string, customer?: FinanceCustomer) => void;
}) {
  const activeReviewed = accounts
    .filter((a) => a.is_active && a.is_reviewed)
    .sort((a, b) =>
      String(a.account_code).localeCompare(String(b.account_code), undefined, { numeric: true }),
    );

  return (
    <div className="management-fields">
      {fields.map((f) => f.type === "customer" ? (
        <CustomerField key={f.key} label={f.label} value={String(values[f.key] ?? "")} disabled={disabled}
          customers={customers} onChange={(id, customer) => onCustomerChange ? onCustomerChange(id, customer) : onChange(f.key, id)} />
      ) : (
        <label key={f.key} className={`management-field ${f.type === "textarea" ? "wide" : ""}`}>
          <span>
            {f.label}
            {f.required ? " *" : ""}
          </span>
          {f.type === "checkbox" ? (
            <span className="management-check">
              <input
                disabled={disabled}
                type="checkbox"
                checked={values[f.key] === true}
                onChange={(e) => onChange(f.key, e.target.checked)}
              />{" "}
              Enabled
            </span>
          ) : f.type === "textarea" ? (
            <textarea
              className="workspace-input"
              rows={5}
              disabled={disabled}
              required={f.required}
              maxLength={16000}
              value={String(values[f.key] ?? "")}
              onChange={(e) => onChange(f.key, e.target.value)}
            />
          ) : f.type === "account" ? (
            <select
              className="workspace-input"
              disabled={disabled}
              required={f.required}
              value={String(values[f.key] ?? "")}
              onChange={(e) => onChange(f.key, e.target.value)}
            >
              <option value="">
                {activeReviewed.length
                  ? "Optional — pick Chart of Accounts entry…"
                  : "No active reviewed accounts loaded"}
              </option>
              {CLASS_ORDER.map((cls) => {
                const group = activeReviewed.filter((a) => a.classification === cls);
                if (!group.length) return null;
                return (
                  <optgroup key={cls} label={cls.toUpperCase()}>
                    {group.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.account_code} · {a.account_name}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          ) : f.type === "select" ? (
            <select
              className="workspace-input"
              disabled={disabled}
              required={f.required}
              value={String(values[f.key] ?? "")}
              onChange={(e) => onChange(f.key, e.target.value)}
            >
              <option value="">Select…</option>
              {f.options?.map((x) => (
                <option key={x} value={x}>
                  {x.replace(/_/g, " ")}
                </option>
              ))}
            </select>
          ) : (
            <input
              className="workspace-input"
              disabled={disabled}
              type={f.type || "text"}
              min={f.min}
              max={f.max}
              step={
                f.type === "number" ? (INTEGER_KEYS.has(f.key) ? 1 : "any") : undefined
              }
              required={f.required}
              maxLength={1000}
              value={String(values[f.key] ?? "")}
              onChange={(e) => onChange(f.key, e.target.value)}
            />
          )}
          {f.help && <small>{f.help}</small>}
        </label>
      ))}
    </div>
  );
}
