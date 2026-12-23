"use client";

import { useEffect, useId, useState } from "react";
import { searchFinanceCustomers } from "@/lib/management/actions";
import { customerLabel, type FinanceCustomer } from "@/lib/management/customer";

export default function CustomerField({ label, value, disabled, customers, onChange }: {
  label: string;
  value: string;
  disabled: boolean;
  customers: FinanceCustomer[];
  onChange: (id: string, customer?: FinanceCustomer) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FinanceCustomer[]>([]);
  const [status, setStatus] = useState("Loading registered customers…");
  const [ready, setReady] = useState(false);
  const id = useId();
  const selected = customers.find((customer) => customer.id === value) ?? results.find((customer) => customer.id === value);

  useEffect(() => {
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const result = await searchFinanceCustomers(query);
        if (!current) return;
        setResults(result.ok ? result.record : []);
        setReady(result.ok);
        setStatus(result.ok
          ? result.record.length === 30 ? "Showing the first 30 matches. Search to narrow the list."
            : result.record.length ? `${result.record.length} registered customer(s) found.` : "No registered customers found."
          : result.error);
      } catch {
        if (current) setStatus("Unable to search the customer directory. Try again or reopen the form.");
      }
    }, query ? 250 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [query]);

  return (
    <>
      <div className="management-field wide">
        <label htmlFor={`${id}-search`}>Find a registered customer</label>
        <input className="workspace-input" id={`${id}-search`} maxLength={100} value={query} disabled={disabled}
          placeholder="Search by name or ASP student ID"
          onChange={(event) => { setQuery(event.target.value); setReady(false); setStatus("Searching…"); }} />
        <small role="status" id={`${id}-status`}>{status}</small>
      </div>
      <label className="management-field">
        <span>{label}</span>
        <select className="workspace-input" value={value} disabled={disabled || (!ready && !value)} aria-describedby={`${id}-status`}
          onChange={(event) => {
            const next = event.target.value;
            onChange(next, results.find((customer) => customer.id === next));
          }}>
          <option value="">No customer selected</option>
          {value && (!ready || !results.some((customer) => customer.id === value)) && (
            <option value={value}>{selected ? customerLabel(selected) : "Existing linked profile"}</option>
          )}
          {ready && results.map((customer) => <option key={customer.id} value={customer.id}>{customerLabel(customer)}</option>)}
        </select>
      </label>
      <label className="management-field">
        <span>Customer profile ID</span>
        <input className="workspace-input" readOnly value={selected?.student_code || value}
          placeholder="Filled automatically after selection" />
        <small>Uses the registration ID. The name and ID always refer to the same profile.</small>
      </label>
    </>
  );
}
