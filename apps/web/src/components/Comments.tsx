"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Trash2 } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { deleteComment, fetchComments, isAuthError, messageFrom, postComment } from "@/lib/api";
import type { CommentItem } from "@/lib/api";
import { timeAgo } from "@/lib/format";

const PAGE = 20;

export default function Comments({ videoId }: { videoId: string }) {
  const { user, token, openAuth } = useApp();
  const [items, setItems] = useState<CommentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(""); setItems([]); setTotal(0);
    fetchComments(videoId, { limit: PAGE }, token || undefined, controller.signal)
      .then((page) => { setItems(page.items); setTotal(page.total); })
      .catch((cause) => { if (!controller.signal.aborted) setError(messageFrom(cause)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [videoId, token]);

  const loadMore = useCallback(async () => {
    setLoadingMore(true); setError("");
    try { const page = await fetchComments(videoId, { limit: PAGE, offset: items.length }, token || undefined); setItems((current) => [...current, ...page.items.filter((c) => !current.some((x) => x.id === c.id))]); setTotal(page.total); }
    catch (cause) { setError(messageFrom(cause)); }
    finally { setLoadingMore(false); }
  }, [videoId, token, items.length]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || !token) return;
    setPosting(true); setError("");
    try {
      const created = await postComment(videoId, body, token);
      setItems((current) => [created, ...current]); setTotal((n) => n + 1); setDraft("");
    } catch (cause) { setError(messageFrom(cause)); if (isAuthError(cause)) openAuth(); }
    finally { setPosting(false); }
  }

  async function remove(comment: CommentItem) {
    if (!token) return;
    setError("");
    try { await deleteComment(videoId, comment.id, token); setItems((current) => current.filter((c) => c.id !== comment.id)); setTotal((n) => Math.max(0, n - 1)); }
    catch (cause) { setError(messageFrom(cause)); if (isAuthError(cause)) openAuth(); }
  }

  return (
    <section className="comments" aria-label="Comments">
      <h2>{total} {total === 1 ? "comment" : "comments"}</h2>
      {user ? (
        <form className="comment-form" onSubmit={submit}>
          <div className="creator-avatar" aria-hidden="true">{user.displayName.slice(0, 1).toUpperCase()}</div>
          <div>
            <textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={1000} rows={2} placeholder="Add a comment…" aria-label="Add a comment" />
            <div className="comment-form-actions"><span className="muted-note">{draft.length}/1000</span><button className="primary-button" disabled={posting || !draft.trim()}>{posting ? "Posting…" : "Comment"}</button></div>
          </div>
        </form>
      ) : <button className="secondary-button" onClick={openAuth}>Sign in to comment</button>}
      {error && <div className="error-banner" role="alert">{error}</div>}
      {loading ? <div className="skeleton related-skel" />
        : items.length === 0 ? <p className="muted-note">No comments yet. Be the first to say something.</p>
        : <ul className="comment-list">{items.map((comment) => (
          <li key={comment.id}>
            <div className="creator-avatar" aria-hidden="true">{comment.user.displayName.slice(0, 1).toUpperCase()}</div>
            <div className="comment-body">
              <div className="comment-head"><strong>{comment.user.displayName}</strong><span>@{comment.user.handle} · {timeAgo(comment.createdAt)}</span></div>
              <p>{comment.body}</p>
            </div>
            {(comment.mine || user?.role === "ADMIN") && <button className="icon-button" onClick={() => void remove(comment)} aria-label="Delete comment"><Trash2 size={16} /></button>}
          </li>))}</ul>}
      {!loading && items.length < total && <button className="secondary-button" onClick={() => void loadMore()} disabled={loadingMore}>{loadingMore ? "Loading…" : "Show more comments"}</button>}
    </section>
  );
}
