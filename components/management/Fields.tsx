"use client";
import type { Field } from "@/lib/management/registry";

const INTEGER_KEYS = new Set(["sort_order", "required_approvals", "quote_validity_days"]);

export default function Fields({
  fields,
  values,
  onChange,
  disabled = false,
}: {
  fields: Field[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
  disabled?: boolean;
}) {
  return (
    <div className="management-fields">
      {fields.map((f) => (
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
