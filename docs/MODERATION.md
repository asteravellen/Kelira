# Content moderation

Kelira's moderation queue is backed by the `ContentReport` table. Apply all pending Prisma migrations before deploying the API:

```bash
npm run db:migrate
```

## Reporting

Signed-in viewers can report a public, ready video once per account:

- `POST /v1/videos/:id/report`
- JSON body: `{ "reason": "SPAM", "details": "optional context" }`
- Reasons: `SPAM`, `HARASSMENT`, `HATEFUL_CONTENT`, `VIOLENCE`, `SEXUAL_CONTENT`, `COPYRIGHT`, `MISINFORMATION`, `OTHER`.
- Details are limited to 1,000 characters. The endpoint is rate-limited to five requests per minute.
- A creator cannot report their own video. Duplicate reports return HTTP 409.

## Administrator review

Only users whose database-backed role is `ADMIN` can use the moderation workspace at `/moderation` or call:

- `GET /v1/moderation/reports?status=PENDING&limit=25&offset=0`
- `PATCH /v1/moderation/reports/:id` with `{ "status": "REVIEWED" | "ACTIONED" | "DISMISSED" }`

The review endpoint is rate-limited to 30 requests per minute. `ACTIONED` changes the reported video visibility to `PRIVATE` in the same database transaction as the report update. This is intentionally conservative: dismissing a report later does not automatically republish a video. An administrator must explicitly restore visibility through an authorized workflow.

## Operational notes

- The web UI hides the moderation navigation from non-admin accounts, but authorization is enforced by the API and must not rely on client-side role checks.
- Configure at least one trusted administrator account by assigning the `ADMIN` role directly in the database using your normal secure administrative process.
- Reporting does not itself determine whether content violates policy. An administrator reviews the report and chooses an outcome.
