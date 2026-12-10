export function parsePaging(query: Record<string, unknown> | undefined, defaults: { limit: number; max: number } = { limit: 30, max: 50 }): { limit: number; offset: number } {
  const int = (value: unknown) => (typeof value === "string" && /^\d{1,6}$/.test(value) ? Number(value) : NaN);
  const limit = int(query?.limit), offset = int(query?.offset);
  return {
    limit: Number.isFinite(limit) && limit >= 1 ? Math.min(limit, defaults.max) : defaults.limit,
    offset: Number.isFinite(offset) ? Math.min(offset, 1000) : 0
  };
}

export function searchTokens(q: unknown): string[] {
  if (typeof q !== "string") return [];
  return q.trim().split(/[^\p{L}\p{N}_@]+/u).map((t) => t.replace(/^@/, "").slice(0, 64)).filter(Boolean).slice(0, 6);
}

/** Every token must match the title, description, or creator handle/name (case-insensitive). */
export function videoWhere(tokens: string[]) {
  const base = { status: "READY" as const, visibility: "PUBLIC" };
  if (!tokens.length) return base;
  const field = (t: string) => ({ contains: t, mode: "insensitive" as const });
  return { ...base, AND: tokens.map((t) => ({ OR: [{ title: field(t) }, { description: field(t) }, { creator: { handle: field(t) } }, { creator: { displayName: field(t) } }] })) };
}

export function parseCommentBody(body: unknown): string | null {
  const text = typeof (body as { body?: unknown } | null)?.body === "string" ? (body as { body: string }).body.trim() : "";
  return text.length >= 1 && text.length <= 1000 ? text : null;
}
