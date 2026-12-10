// Minimal in-memory stand-ins for Fastify and Prisma so route logic can be tested without installing dependencies.
type Handler = (req: any, reply: any) => Promise<unknown> | unknown;
type Route = { method: string; parts: string[]; handler: Handler };

export function makeApp() {
  const routes: Route[] = [];
  const add = (method: string) => (path: string, a: unknown, b?: unknown) => { routes.push({ method, parts: path.split("/").filter(Boolean), handler: (b ?? a) as Handler }); };
  const app: any = { get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE") };
  return {
    app,
    async register(plugin: (app: any) => Promise<void>, prefix: string) {
      const inner: any = {};
      const sub: Route[] = [];
      for (const m of ["get", "post", "put", "patch", "delete"]) inner[m] = (path: string, a: unknown, b?: unknown) => sub.push({ method: m.toUpperCase(), parts: [...prefix.split("/").filter(Boolean), ...path.split("/").filter(Boolean)], handler: (b ?? a) as Handler });
      await plugin(inner);
      routes.push(...sub);
    },
    async inject(method: string, url: string, opts: { headers?: Record<string, string>; body?: unknown } = {}) {
      const [path, qs = ""] = url.split("?");
      const parts = path.split("/").filter(Boolean);
      const route = routes.find((r) => r.method === method && r.parts.length === parts.length && r.parts.every((p, i) => p.startsWith(":") || p === parts[i]));
      if (!route) return { status: 404, body: { error: "no route" } as any };
      const params: Record<string, string> = {};
      route.parts.forEach((p, i) => { if (p.startsWith(":")) params[p.slice(1)] = parts[i]; });
      const query = Object.fromEntries(new URLSearchParams(qs));
      let status = 200;
      const reply: any = { code(n: number) { status = n; return reply; }, header() { return reply; }, send(payload: unknown) { return { __sent: payload }; } };
      const out: any = await route.handler({ params, query, headers: Object.fromEntries(Object.entries(opts.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])), body: opts.body }, reply);
      const body = out && typeof out === "object" && "__sent" in out ? out.__sent : out;
      return { status, body: JSON.parse(JSON.stringify(body)) as any };
    }
  };
}

type Row = Record<string, any>;
export function makeDb() {
  const t = { user: [] as Row[], video: [] as Row[], comment: [] as Row[], like: [] as Row[], sub: [] as Row[] };
  let seq = 0;
  const matches = (row: Row, where: Row | undefined): boolean => !where || Object.entries(where).every(([k, v]) => row[k] === v);
  const db: any = {
    user: { findUnique: async ({ where }: any) => t.user.find((u) => (where.id ? u.id === where.id : u.handle === where.handle)) ?? null },
    video: {
      findFirst: async ({ where }: any) => {
        const v = t.video.find((x) => matches(x, { id: where.id, status: where.status, visibility: where.visibility }));
        if (!v) return null;
        const creator = t.user.find((u) => u.id === v.creatorId)!;
        return { ...v, creator: { handle: creator.handle, displayName: creator.displayName }, _count: { likes: t.like.filter((l) => l.videoId === v.id).length, comments: t.comment.filter((c) => c.videoId === v.id).length } };
      },
      count: async ({ where }: any) => t.video.filter((x) => matches(x, where)).length
    },
    videoLike: {
      findUnique: async ({ where: { userId_videoId: k } }: any) => t.like.find((l) => l.userId === k.userId && l.videoId === k.videoId) ?? null,
      upsert: async ({ where: { userId_videoId: k }, create }: any) => { if (!t.like.some((l) => l.userId === k.userId && l.videoId === k.videoId)) t.like.push({ ...create }); },
      deleteMany: async ({ where }: any) => { t.like = t.like.filter((l) => !matches(l, where)); },
      count: async ({ where }: any) => t.like.filter((l) => matches(l, where)).length
    },
    subscription: {
      findUnique: async ({ where: { subscriberId_creatorId: k } }: any) => t.sub.find((s) => s.subscriberId === k.subscriberId && s.creatorId === k.creatorId) ?? null,
      upsert: async ({ where: { subscriberId_creatorId: k }, create }: any) => { if (!t.sub.some((s) => s.subscriberId === k.subscriberId && s.creatorId === k.creatorId)) t.sub.push({ ...create }); },
      deleteMany: async ({ where }: any) => { t.sub = t.sub.filter((s) => !matches(s, where)); },
      count: async ({ where }: any) => t.sub.filter((s) => matches(s, where)).length
    },
    comment: {
      findMany: async ({ where, skip = 0, take = 20 }: any) => t.comment.filter((c) => matches(c, where)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(skip, skip + take).map((c) => ({ ...c, user: t.user.find((u) => u.id === c.userId) })),
      count: async ({ where }: any) => t.comment.filter((c) => matches(c, where)).length,
      findFirst: async ({ where }: any) => t.comment.find((c) => matches(c, where)) ?? null,
      create: async ({ data }: any) => { const row = { id: `c${++seq}`, createdAt: new Date(2026, 11, 1, 0, 0, seq).toISOString(), ...data }; t.comment.push(row); return { ...row, user: t.user.find((u) => u.id === data.userId) }; },
      delete: async ({ where }: any) => { t.comment = t.comment.filter((c) => c.id !== where.id); }
    }
  };
  return { db, t };
}

export const tokens = (users: Record<string, Row>) => async (header: string | undefined) => { const u = header ? users[header.replace("Bearer ", "")] : undefined; return u ? { id: u.id, role: u.role } : null; };
