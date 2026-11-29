# Content calendar — Cloudflare version

The client-approval calendar running on your own Cloudflare account, independent
of Claude. One Worker serves the app, keeps data in a private D1 database and
uploads in a private R2 bucket, checks every sign-in through Cloudflare Access,
and (when switched on) posts approved posts through Buffer when they're due.

```
src/worker.js        the server: API, sign-in checks, permissions, Buffer, auto-posting
public/index.html    the app
public/cloud-store.js connects the app to the server
public/seed.json     starter account (Crescent Butterfly), imported on the designer's first visit
public/media/        starter account images
wrangler.jsonc       Worker settings (name, database, bucket, timer, variables)
```

## Who can do what

- **Designer** (emails in `DESIGNERS`): everything.
- **Client** (emails listed in that client's Settings → Client sign-in): sees only
  their own client's calendar. Can approve, request changes, comment, and send
  profile change requests. Can't edit posts, delete, upload or use Buffer.
- Anyone else is refused, even if they get past the sign-in screen.

## Setup

1. **Workers & Pages → Create → Import a repository** → `my-work`.
   Project name `cb-calendar`, path `/cloud`, deploy command `npx wrangler deploy`.
   The database and bucket are created on the first deploy.
2. **Protect with Cloudflare Access** (Worker → Settings → Domains & Routes →
   workers.dev → enable Cloudflare Access). Add your email and each client's
   email to the Access policy. Copy the **team name** and **AUD tag**.
3. In `wrangler.jsonc`, fill `ACCESS_TEAM`, `ACCESS_AUD` and `PUBLIC_ORIGIN`
   (the Worker's https address). Push — Cloudflare redeploys.
4. **Secrets** (Worker → Settings → Variables and secrets → Add → Secret):
   - `MEDIA_SECRET` — any long random text (signs the image links Buffer fetches)
   - `BUFFER_TOKEN` — Buffer → Settings → API → create key
5. **Let Buffer fetch images:** in Zero Trust → Access → Applications, add a
   self-hosted application for the same workers.dev address with path `pub/*`
   and a **Bypass – Everyone** policy. Those links are unguessable and signed.
6. **Auto-posting:** set `AUTO_POST` to `"on"` in `wrangler.jsonc`, then tick
   "Post approved posts automatically" in a client's Settings and pick their
   Buffer channels. Every 5 minutes, approved posts that are due go out.

Never put the Buffer key or any secret in this repo — the repo is public.
