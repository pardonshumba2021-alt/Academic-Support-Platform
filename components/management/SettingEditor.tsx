"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save, History } from "lucide-react";
import { settings, type Field } from "@/lib/management/registry";
import { saveSetting } from "@/lib/management/actions";
import Fields from "./Fields";

function projectSetting(fields: Field[], source: Record<string, unknown> | null | undefined) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    out[f.key] = source?.[f.key] ?? (f.type === "checkbox" ? false : "");
  }
  return out;
}

export default function SettingEditor({ settingKey, row }: { settingKey: string; row: any }) {
  const def = settings[settingKey];
  const [values, setValues] = useState<Record<string, unknown>>(() =>
    projectSetting(def.fields, row?.value),
  );
  const [revision, setRevision] = useState<number>(row?.workspace_revision ?? 0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const router = useRouter();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    setIsError(false);
    const res = await saveSetting(settingKey, projectSetting(def.fields, values), revision);
    if (res.ok) {
      setRevision(res.record.workspace_revision);
      setValues(projectSetting(def.fields, res.record.value));
      setMessage("Saved to the database. The new revision is active.");
      setIsError(false);
      router.refresh();
    } else {
      setMessage(res.error);
      setIsError(true);
    }
    setBusy(false);
  }

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2>{def.title}</h2>
          <p>{def.description}</p>
        </div>
        <span className="badge blue">Revision {revision}</span>
      </div>
      <form className="panel-body" onSubmit={submit}>
        <Fields
          fields={def.fields}
          values={values}
          disabled={busy}
          onChange={(k, v) => setValues((x) => ({ ...x, [k]: v }))}
        />
        <div className="management-actions">
          <button className="exec-button primary" disabled={busy}>
            <Save size={14} />
            {busy ? "Saving…" : "Save configuration"}
          </button>
          <span className="quiet-note">
            <History size={12} style={{ display: "inline", marginRight: 5 }} />
            Every saved change is versioned and audited.
          </span>
        </div>
        {message && (
          <p
            role={isError ? "alert" : "status"}
            className={`management-feedback${isError ? " is-error" : ""}`}
          >
            {message}
          </p>
        )}
      </form>
    </section>
  );
}
