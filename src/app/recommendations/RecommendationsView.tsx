"use client";

import { useState } from "react";
import { RECOMMENDATION_STATUSES, Recommendation } from "@/lib/appTypes";
import { formatDate } from "@/lib/format";
import { EmptyState } from "@/components/ui";
import {
  createRecommendation,
  deleteRecommendation,
  setRecommendationStatus,
  updateRecommendation,
} from "./actions";

const STATUS_COLOR: Record<string, string> = {
  Requested: "var(--text-muted)",
  "In Progress": "var(--warning)",
  Submitted: "var(--text)",
};

export default function RecommendationsView({ letters, readOnly = false }: { letters: Recommendation[]; readOnly?: boolean }) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const submitted = letters.filter((l) => l.status === "Submitted").length;

  return (
    <>
      {letters.length > 0 && (
        <>
          <div className="grid grid-cols-3" style={{ gap: "var(--sp-2)", marginBottom: "var(--sp-4)" }}>
            {[
              ["Letters requested", String(letters.length)],
              ["Submitted", String(submitted)],
              ["Outstanding", String(letters.length - submitted)],
            ].map(([label, value]) => (
              <div key={label} className="card">
                <p className="stat-label">{label}</p>
                <span className="stat-value">{value}</span>
              </div>
            ))}
          </div>
          <hr className="rule" />
        </>
      )}

      <div className="flex items-center justify-between gap-3 flex-wrap" style={{ marginBottom: "var(--sp-2)" }}>
        <p className="section-title flex items-center gap-2" style={{ margin: 0, border: 0, padding: 0 }}>
          Letters
        </p>
        {!readOnly && (
          <button onClick={() => setAdding(!adding)} className="btn btn-primary">
            {adding ? "Cancel" : "Add a letter"}
          </button>
        )}
      </div>

      {!readOnly && adding && (
        <form
          action={async (fd) => { await createRecommendation(fd); setAdding(false); }}
          className="card"
          style={{ padding: "var(--sp-2)", marginBottom: "var(--sp-2)" }}
        >
          <div className="grid grid-cols-1 md:grid-cols-4" style={{ gap: "var(--sp-2)", marginBottom: "var(--sp-2)" }}>
            <div>
              <label htmlFor="recommender-name-input" className="label">Who is writing it</label>
              <input id="recommender-name-input" name="recommender_name" required placeholder="Dr. Patel" className="field" />
            </div>
            <div>
              <label htmlFor="relationship-input" className="label">Relationship</label>
              <input id="relationship-input" name="relationship" placeholder="Research PI" className="field" />
            </div>
            <div>
              <label htmlFor="date-requested-input" className="label">Requested</label>
              <input id="date-requested-input" name="date_requested" type="date" className="field" />
            </div>
            <div>
              <label htmlFor="status-input" className="label">Status</label>
              <select id="status-input" name="status" className="field">
                {RECOMMENDATION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: "var(--sp-2)", marginBottom: "var(--sp-2)" }}>
            <div>
              <label htmlFor="assigned-schools-input" className="label">Schools it goes to</label>
              <input id="assigned-schools-input" name="assigned_schools" placeholder="Comma separated, e.g. Yale, Duke" className="field" />
            </div>
            <div>
              <label htmlFor="notes-input" className="label">Notes</label>
              <input id="notes-input" name="notes" placeholder="Sent packet on 12 MAY" className="field" />
            </div>
          </div>
          <button type="submit" className="btn btn-primary">Save</button>
        </form>
      )}

      {letters.length === 0 && !adding ? (
        <EmptyState title="No letters logged">
          {"Track each letter you have requested, who is writing it, and which schools it has been assigned to."}
          </EmptyState>
      ) : (
        <div style={{ display: "grid", gap: "var(--sp-2)" }}>
          {letters.map((l) => (
            <div key={l.id} className="card" style={{ padding: "var(--sp-2)" }}>
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap" style={{ marginBottom: 4 }}>
                    <span
                      className="badge"
                      style={{ color: STATUS_COLOR[l.status], background: "transparent", borderColor: "var(--border-strong)" }}
                    >
                      {l.status}
                    </span>
                    {l.date_requested && <span className="meta">Requested {formatDate(l.date_requested)}</span>}
                  </div>
                  <h3 className="text-base font-semibold">{l.recommender_name}</h3>
                  {l.relationship && (
                    <p className="text-sm" style={{ color: "var(--text-muted)" }}>{l.relationship}</p>
                  )}
                  {l.assigned_schools?.length > 0 && (
                    <p className="text-xs tnum" style={{ color: "var(--text-muted)", marginTop: 4 }}>
                      ASSIGNED: {l.assigned_schools.join(" / ")}
                    </p>
                  )}
                  {l.notes && (
                    <p className="text-sm" style={{ color: "var(--text-muted)", marginTop: 4 }}>{l.notes}</p>
                  )}
                </div>
                {readOnly ? (
                  <button type="button" onClick={() => deleteRecommendation(l.id)} className="btn btn-ghost flex-shrink-0">
                    Delete
                  </button>
                ) : (
                <div className="flex items-center gap-2 flex-shrink-0">
                  <select
                    defaultValue={l.status}
                    onChange={(e) => setRecommendationStatus(l.id, e.target.value)}
                    className="field"
                    style={{ width: 132, fontSize: "var(--text-xs)" }}
                    aria-label={`Status for ${l.recommender_name}`}
                  >
                    {RECOMMENDATION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                  <button onClick={() => setEditing(editing === l.id ? null : l.id)} className="btn btn-secondary">
                    {editing === l.id ? "Close" : "Edit"}
                  </button>
                </div>
                )}
              </div>

              {!readOnly && editing === l.id && (
                <form
                  action={async (fd) => { await updateRecommendation(l.id, fd); setEditing(null); }}
                  style={{ marginTop: "var(--sp-2)", paddingTop: "var(--sp-2)", borderTop: "1px dashed var(--border-strong)" }}
                >
                  <div className="grid grid-cols-1 md:grid-cols-4" style={{ gap: "var(--sp-2)", marginBottom: "var(--sp-2)" }}>
                    <div>
                      <label htmlFor={`recommender-name-input-${l.id}`} className="label">Who is writing it</label>
                      <input id={`recommender-name-input-${l.id}`} name="recommender_name" defaultValue={l.recommender_name} required className="field" />
                    </div>
                    <div>
                      <label htmlFor={`relationship-input-${l.id}`} className="label">Relationship</label>
                      <input id={`relationship-input-${l.id}`} name="relationship" defaultValue={l.relationship ?? ""} className="field" />
                    </div>
                    <div>
                      <label htmlFor={`date-requested-input-${l.id}`} className="label">Requested</label>
                      <input id={`date-requested-input-${l.id}`} name="date_requested" type="date" defaultValue={l.date_requested ?? ""} className="field" />
                    </div>
                    <div>
                      <label htmlFor={`status-input-${l.id}`} className="label">Status</label>
                      <select id={`status-input-${l.id}`} name="status" defaultValue={l.status} className="field">
                        {RECOMMENDATION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2" style={{ gap: "var(--sp-2)", marginBottom: "var(--sp-2)" }}>
                    <div>
                      <label htmlFor={`assigned-schools-input-${l.id}`} className="label">Schools it goes to</label>
                      <input id={`assigned-schools-input-${l.id}`} name="assigned_schools" defaultValue={(l.assigned_schools ?? []).join(", ")} className="field" />
                    </div>
                    <div>
                      <label htmlFor={`notes-input-${l.id}`} className="label">Notes</label>
                      <input id={`notes-input-${l.id}`} name="notes" defaultValue={l.notes ?? ""} className="field" />
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="submit" className="btn btn-primary">Save</button>
                    <button
                      type="button"
                      onClick={() => deleteRecommendation(l.id)}
                      className="text-xs font-semibold"
                      style={{
                        padding: "7px var(--sp-2)", color: "var(--danger)", background: "var(--surface)",
                        border: "1px solid var(--danger)", borderRadius: "var(--radius)", cursor: "pointer",
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
