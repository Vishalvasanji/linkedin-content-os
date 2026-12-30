"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ApiEnvelope, ConnectorStatus, ContentItem, ContentStatus, Weekday } from "@/lib/types";
import { STATUSES } from "@/lib/types";
import { mergeItems } from "@/lib/sync";
import { getPublishingWeek, WORKFLOW } from "@/lib/week";

type View = "week" | "approved" | "library" | "settings";
type Modal = { type: "edit" | "reject"; item: ContentItem } | null;

const NAV: Array<{ view: View; href: string; label: string }> = [
  { view: "week", href: "/week", label: "This Week" },
  { view: "approved", href: "/approved", label: "Approved" },
  { view: "library", href: "/library", label: "Content Library" },
  { view: "settings", href: "/settings", label: "Settings" }
];

export function ContentOS({ view }: { view: View }) {
  const publishingWeek = useMemo(() => getPublishingWeek(), []);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [status, setStatus] = useState<ConnectorStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [lastSync, setLastSync] = useState<string>(new Date(0).toISOString());
  const [modal, setModal] = useState<Modal>(null);
  const [busyId, setBusyId] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const query = view === "week" ? `?week=${encodeURIComponent(publishingWeek.week)}` : view === "approved" ? "?status=Approved" : "";
      const [listResult, statusResult] = await Promise.all([
        api<ContentItem[]>(`/api/content/list${query}`),
        api<ConnectorStatus>("/api/content/status")
      ]);
      setItems(listResult);
      setStatus(statusResult);
      setLastSync(statusResult.lastSync ?? new Date().toISOString());
    } catch (caught) {
      setError(messageOf(caught));
    } finally {
      setLoading(false);
    }
  }, [publishingWeek.week, view]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (view !== "week" && view !== "approved" && view !== "library") return;
    const timer = window.setInterval(async () => {
      try {
        const changes = await api<unknown>(`/api/content/changes?since=${encodeURIComponent(lastSync)}`);
        const ids = changedIds(changes);
        if (!ids.length) { setLastSync(new Date().toISOString()); return; }
        const results = await Promise.allSettled(ids.map((id) => api<ContentItem>(`/api/content/file?id=${encodeURIComponent(id)}`)));
        const refreshed: ContentItem[] = [];
        const deletedIds = new Set<string>();
        results.forEach((result, index) => {
          if (result.status === "fulfilled") refreshed.push(result.value);
          else if (result.reason instanceof ApiError && result.reason.code === "NOT_FOUND") deletedIds.add(ids[index]);
          else throw result.reason;
        });
        setItems((current) => mergeItems(current, refreshed, deletedIds));
        setLastSync(new Date().toISOString());
      } catch (caught) {
        setError(messageOf(caught));
      }
    }, 45000);
    return () => window.clearInterval(timer);
  }, [lastSync, view]);

  const updateCanonical = (item: ContentItem) => setItems((current) => mergeItems(current, [item]));
  const act = async (item: ContentItem, action: "approve" | "reject", reason?: string) => {
    setBusyId(item.id); setError(""); setNotice("");
    try {
      const updated = await api<ContentItem>(`/api/content/${action}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId: item.fileId, expectedUpdatedAt: item.updatedAt, expectedPost: item.finalPost, reason })
      });
      updateCanonical(updated);
      setModal(null);
      setNotice(action === "approve" ? "Approved in Google Drive. Nothing was published." : "Rejected in Google Drive.");
    } catch (caught) { setError(messageOf(caught)); }
    finally { setBusyId(""); }
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="LinkedIn Content OS home">
          <span className="brand-mark">LC</span><span>LinkedIn <br />Content OS</span>
        </Link>
        <nav aria-label="Primary navigation">
          {NAV.map((item) => <Link key={item.view} href={item.href} aria-current={view === item.view ? "page" : undefined}>{item.label}</Link>)}
        </nav>
        <div className="source-note"><span className={status?.healthy ? "health-dot healthy" : "health-dot"} />Google Drive is canonical</div>
      </aside>
      <main>
        <header className="topbar">
          <div><p className="eyebrow">Editorial control</p><h1>{NAV.find((item) => item.view === view)?.label}</h1></div>
          <button className="quiet-button" onClick={() => void load()} disabled={loading}>Refresh from Drive</button>
        </header>
        {error && <div className="alert error" role="alert"><span>{error}</span><button onClick={() => void load()}>Retry</button></div>}
        {notice && <div className="alert success" role="status">{notice}</div>}
        {loading ? <Loading /> : (
          <>
            {view === "week" && <WeekView items={items} week={publishingWeek} onEdit={(item) => setModal({ type: "edit", item })} onReject={(item) => setModal({ type: "reject", item })} onApprove={(item) => void act(item, "approve")} busyId={busyId} />}
            {view === "approved" && <ApprovedView items={items.filter((item) => item.status === "Approved")} />}
            {view === "library" && <LibraryView items={items} />}
            {view === "settings" && <SettingsView status={status} lastSync={lastSync} />}
          </>
        )}
      </main>
      {modal && <ReviewModal modal={modal} busy={busyId === modal.item.id} onClose={() => setModal(null)} onSaved={(item, message) => { updateCanonical(item); setModal(null); setNotice(message); }} onError={setError} onReject={(reason) => void act(modal.item, "reject", reason)} />}
    </div>
  );
}

function WeekView({ items, week, onEdit, onReject, onApprove, busyId }: {
  items: ContentItem[]; week: ReturnType<typeof getPublishingWeek>;
  onEdit: (item: ContentItem) => void; onReject: (item: ContentItem) => void;
  onApprove: (item: ContentItem) => void; busyId: string;
}) {
  return <section aria-labelledby="week-heading">
    <div className="section-heading"><div><h2 id="week-heading">Publishing week</h2><p>{formatDate(week.dates.Monday)} — {formatDate(week.dates.Sunday)}</p></div><span className="week-code">{week.week}</span></div>
    <div className="week-grid">{WORKFLOW.map((day) => {
      const item = items.find((candidate) => candidate.day === day && candidate.week === week.week);
      return <DayCard key={day} day={day} category={item?.category || item?.title || "Daily post"} plannedDate={week.dates[day]} item={item} onEdit={onEdit} onReject={onReject} onApprove={onApprove} busy={Boolean(item && busyId === item.id)} />;
    })}</div>
  </section>;
}

function DayCard({ day, category, plannedDate, item, onEdit, onReject, onApprove, busy }: {
  day: Weekday; category: string; plannedDate: string; item?: ContentItem; busy: boolean;
  onEdit: (item: ContentItem) => void; onReject: (item: ContentItem) => void; onApprove: (item: ContentItem) => void;
}) {
  const status = item?.status ?? "Not Started";
  const actionable = item && status === "Ready for Review";
  return <article className={`day-card ${status === "Approved" ? "approved-card" : ""}`}>
    <div className="card-top"><div><p className="day">{day}</p><h3>{category}</h3></div><Status status={status} /></div>
    <p className="planned">Planned {formatDate(item?.plannedDate || plannedDate)}</p>
    <div className="preview"><span>Final post</span><p>{item?.finalPost || "No review package has been created in Google Drive."}</p></div>
    <div className="metadata">
      {item?.reviewPackageUrl ? <a href={item.reviewPackageUrl} target="_blank" rel="noreferrer">Open review package ↗</a> : <span>No Drive package</span>}
      <span>{item ? `Updated ${formatTime(item.updatedAt)}` : "Awaiting source file"}</span>
    </div>
    {actionable && <div className="actions" aria-label={`${day} review actions`}>
      <button onClick={() => onEdit(item)}>Edit</button><button onClick={() => onReject(item)}>Reject</button><button className="primary" onClick={() => onApprove(item)} disabled={busy}>{busy ? "Saving…" : "Approve"}</button>
    </div>}
  </article>;
}

function ApprovedView({ items }: { items: ContentItem[] }) {
  if (!items.length) return <Empty title="No approved content" body="Items appear here only after Drive reports an Approved status." />;
  return <div className="list-stack">{items.map((item) => <article className="library-row" key={item.id}><div><p className="day">{item.day} · {formatDate(item.plannedDate)}</p><h2>{item.category}</h2><p>{item.finalPost}</p></div><div className="row-side"><Status status={item.status} /><a href={item.reviewPackageUrl} target="_blank" rel="noreferrer">Review package ↗</a></div></article>)}</div>;
}

function LibraryView({ items }: { items: ContentItem[] }) {
  const [week, setWeek] = useState("All"); const [day, setDay] = useState("All"); const [category, setCategory] = useState("All"); const [status, setStatus] = useState("All");
  const options = (key: keyof ContentItem) => ["All", ...Array.from(new Set(items.map((item) => item[key]).filter(Boolean) as string[]))];
  const filtered = items.filter((item) => (week === "All" || item.week === week) && (day === "All" || item.day === day) && (category === "All" || item.category === category) && (status === "All" || item.status === status));
  return <section><div className="filters"><Filter label="Week" value={week} setValue={setWeek} options={options("week")} /><Filter label="Day" value={day} setValue={setDay} options={options("day")} /><Filter label="Category" value={category} setValue={setCategory} options={options("category")} /><Filter label="Status" value={status} setValue={setStatus} options={["All", ...STATUSES]} /></div>{filtered.length ? <div className="list-stack">{filtered.map((item) => <article className="library-row" key={item.id}><div><p className="day">{item.day} · {formatDate(item.plannedDate)}</p><h2>{item.category}</h2><p>{item.finalPost || "No final-post text available."}</p></div><div className="row-side"><Status status={item.status} /><a href={item.reviewPackageUrl} target="_blank" rel="noreferrer">Review package ↗</a></div></article>)}</div> : <Empty title="No matching content" body="Adjust the filters to see more Drive-backed items." />}</section>;
}

function Filter({ label, value, setValue, options }: { label: string; value: string; setValue: (value: string) => void; options: readonly string[] }) {
  return <label>{label}<select value={value} onChange={(event) => setValue(event.target.value)}>{options.map((option) => <option key={option}>{option}</option>)}</select></label>;
}

function SettingsView({ status, lastSync }: { status: ConnectorStatus | null; lastSync: string }) {
  return <section><div className="health-panel"><div><p className="eyebrow">Connector</p><h2>{status?.healthy ? "Healthy" : "Attention required"}</h2><p>{status?.message || (status?.healthy ? "The server-side Drive connector is responding." : "The connector did not report a healthy state.")}</p></div><span className={status?.healthy ? "large-health healthy" : "large-health"}>{status?.healthy ? "Operational" : "Unavailable"}</span></div><div className="metrics"><Metric label="Content Brain" value={status?.counts.contentBrain ?? 0} /><Metric label="Working Assets" value={status?.counts.workingAssets ?? 0} /><Metric label="Video" value={status?.counts.video ?? 0} /><Metric label="Published" value={status?.counts.published ?? 0} /></div><div className="settings-detail"><span>Last successful sync</span><strong>{lastSync === new Date(0).toISOString() ? "Not yet synchronized" : formatTime(lastSync)}</strong></div></section>;
}

function ReviewModal({ modal, busy, onClose, onSaved, onError, onReject }: { modal: NonNullable<Modal>; busy: boolean; onClose: () => void; onSaved: (item: ContentItem, message: string) => void; onError: (message: string) => void; onReject: (reason: string) => void }) {
  const [value, setValue] = useState(modal.type === "edit" ? modal.item.finalPost : "");
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!value.trim()) { onError("Final post text is required."); return; }
    setSaving(true); onError("");
    try {
      const item = await api<ContentItem>("/api/content/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileId: modal.item.fileId, expectedUpdatedAt: modal.item.updatedAt, finalPost: value }) });
      onSaved(item, "Saved to Google Drive and refreshed from the canonical file.");
    } catch (caught) { onError(messageOf(caught)); }
    finally { setSaving(false); }
  };
  const title = modal.type === "edit" ? "Edit final post" : "Reject review package";
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><div><p className="day">{modal.item.day}</p><h2 id="modal-title">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close dialog">×</button></div>{modal.type === "reject" ? <><p>Rejecting removes this item from review and records Rejected in Drive. Nothing will be published.</p><label>Optional reason<textarea value={value} onChange={(event) => setValue(event.target.value)} rows={5} placeholder="Why should this package be rejected?" /></label><div className="modal-actions"><button onClick={onClose}>Cancel</button><button className="danger" onClick={() => onReject(value)} disabled={busy}>{busy ? "Rejecting…" : "Confirm reject"}</button></div></> : <><label>Final post<textarea value={value} onChange={(event) => setValue(event.target.value)} rows={16} autoFocus /></label><p className="modal-note">Your change is saved only after Drive accepts it and the canonical file is re-read.</p><div className="modal-actions"><button onClick={onClose}>Cancel</button><button className="primary" onClick={() => void save()} disabled={saving}>{saving ? "Saving…" : "Save to Drive"}</button></div></>}</div></div>;
}

function Status({ status }: { status: ContentStatus }) { return <span className={`status status-${status.toLowerCase().replaceAll(" ", "-")}`}>{status}</span>; }
function Metric({ label, value }: { label: string; value: number }) { return <div className="metric"><strong>{value.toLocaleString()}</strong><span>{label}</span></div>; }
function Empty({ title, body }: { title: string; body: string }) { return <div className="empty"><h2>{title}</h2><p>{body}</p></div>; }
function Loading() { return <div className="loading" role="status" aria-label="Loading Drive content"><div /><div /><div /></div>; }

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, cache: "no-store" });
  let payload: ApiEnvelope<T>;
  try { payload = await response.json() as ApiEnvelope<T>; }
  catch { throw new ApiError("The server returned an unreadable response.", "MALFORMED_RESPONSE", response.status); }
  if (!response.ok || !payload.success || payload.data === undefined) {
    throw new ApiError(payload.error || `Request failed (${response.status}).`, payload.code || "REQUEST_FAILED", response.status);
  }
  return payload.data;
}
class ApiError extends Error {
  constructor(message: string, public code: string, public status: number) { super(message); }
}
function messageOf(error: unknown) { return error instanceof Error ? error.message : "An unexpected error occurred."; }
function changedIds(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const record = value as Record<string, unknown>;
  const list = Array.isArray(value) ? value : ([record.files, record.changes, record.items, record.results].find(Array.isArray) ?? []);
  return (list as unknown[]).map((entry) => typeof entry === "string" ? entry : entry && typeof entry === "object" ? String((entry as Record<string, unknown>).fileId ?? (entry as Record<string, unknown>).id ?? "") : "").filter(Boolean);
}
function formatDate(value: string) { const date = new Date(`${value}T12:00:00`); return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(date); }
function formatTime(value: string) { const date = new Date(value); return Number.isNaN(date.getTime()) ? "Unknown" : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(date); }
