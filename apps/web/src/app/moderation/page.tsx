"use client";

import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/AppShell";
import { fetchModerationReports, isAuthError, messageFrom, updateModerationReport } from "@/lib/api";
import type { ModerationReport, ReportStatus } from "@/lib/api";

const FILTERS: { value: ReportStatus | "ALL"; label: string }[] = [
  { value: "PENDING", label: "Pending" }, { value: "REVIEWED", label: "Reviewed" },
  { value: "ACTIONED", label: "Actioned" }, { value: "DISMISSED", label: "Dismissed" }, { value: "ALL", label: "All reports" }
];
const reasonLabel = (value: string) => value.toLowerCase().replaceAll("_", " ");
const dateLabel = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));

export default function ModerationPage() {
  const { user, token, openAuth } = useApp();
  const [status, setStatus] = useState<ReportStatus | "ALL">("PENDING");
  const [items, setItems] = useState<ModerationReport[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!token || user?.role !== "ADMIN") { setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const result = await fetchModerationReports(token, { status: status === "ALL" ? undefined : status, limit: 100 });
      setItems(result.items); setTotal(result.total);
    } catch (cause) { setError(messageFrom(cause)); if (isAuthError(cause)) openAuth(); }
    finally { setLoading(false); }
  }, [token, user?.role, status, openAuth]);

  useEffect(() => { void load(); }, [load]);

  async function update(id: string, next: Exclude<ReportStatus, "PENDING">) {
    if (busyId) return;
    setBusyId(id); setError("");
    try {
      await updateModerationReport(id, next, token);
      setItems(current => current.map(item => item.id === id ? { ...item, status: next } : item));
      if (status !== "ALL" && status !== next) setItems(current => current.filter(item => item.id !== id));
      setTotal(value => Math.max(0, value - (status !== "ALL" && status !== next ? 1 : 0)));
    } catch (cause) { setError(messageFrom(cause)); if (isAuthError(cause)) openAuth(); }
    finally { setBusyId(""); }
  }

  if (!user) return <section className="moderation-gate"><span className="eyebrow">TRUST & SAFETY</span><h1>Sign in to continue</h1><p>Administrator access is required to review community reports.</p><button className="primary-button" onClick={openAuth}>Sign in</button></section>;
  if (user.role !== "ADMIN") return <section className="moderation-gate"><span className="eyebrow">TRUST & SAFETY</span><h1>Restricted workspace</h1><p>This area is available to Kelira administrators only.</p></section>;

  return <div className="moderation-page">
    <header className="moderation-heading"><div><span className="eyebrow">TRUST & SAFETY</span><h1>Moderation queue</h1><p>{total.toLocaleString()} report{total === 1 ? "" : "s"} in this view · oldest reports are reviewed first</p></div><button className="secondary-button" onClick={() => void load()} disabled={loading}>Refresh</button></header>
    <nav className="moderation-filters" aria-label="Filter reports">{FILTERS.map(filter => <button key={filter.value} className={status === filter.value ? "active" : ""} onClick={() => setStatus(filter.value)}>{filter.label}</button>)}</nav>
    {error && <p className="moderation-error" role="alert">{error}</p>}
    {loading ? <div className="moderation-empty">Loading reports…</div> : !items.length ? <div className="moderation-empty">No reports in this queue.</div> :
      <section className="moderation-list" aria-label="Reports">{items.map(report => <article className="moderation-report" key={report.id}>
        <div className="moderation-report-top"><div><h2>{report.video.title}</h2><div className="moderation-report-meta"><span>{reasonLabel(report.reason)}</span><span>Reported by @{report.reporter.handle}</span><span>Creator @{report.video.creator.handle}</span><span>{dateLabel(report.createdAt)}</span></div></div><span className="moderation-status">{report.status}</span></div>
        {report.details && <p>{report.details}</p>}
        <div className="moderation-report-actions">
          <a className="secondary-button" href={`/watch/${encodeURIComponent(report.video.id)}`} target="_blank" rel="noreferrer">Open video</a>
          {report.status === "PENDING" && <><button className="secondary-button" disabled={busyId === report.id || Boolean(busyId)} onClick={() => void update(report.id, "REVIEWED")}>Mark reviewed</button><button className="danger-button" disabled={busyId === report.id || Boolean(busyId)} onClick={() => void update(report.id, "ACTIONED")}>Take down video</button><button className="secondary-button" disabled={busyId === report.id || Boolean(busyId)} onClick={() => void update(report.id, "DISMISSED")}>Dismiss</button></>}
          {report.status === "REVIEWED" && <><button className="danger-button" disabled={Boolean(busyId)} onClick={() => void update(report.id, "ACTIONED")}>Take down video</button><button className="secondary-button" disabled={Boolean(busyId)} onClick={() => void update(report.id, "DISMISSED")}>Dismiss</button></>}
        </div>
      </article>)}</section>}
  </div>;
}
