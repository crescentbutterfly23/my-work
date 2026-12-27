# Crescent Butterfly

**→ [my-work.crescentbutterfly23.workers.dev](https://my-work.crescentbutterfly23.workers.dev/)**

The website for **Crescent Butterfly Graphic Design** — Natalie Cruz Serrat.
Static site, no build step, deployed on GitHub Pages.

[![Behance](https://img.shields.io/badge/Behance-crescentbutterfly-1769ff?logo=behance&logoColor=white)](https://www.behance.net/crescentbutterfly)
[![Email](https://img.shields.io/badge/Email-crescentbutterfly23%40gmail.com-ba132f)](mailto:crescentbutterfly23@gmail.com)

## Deploying

Pushing to `main` publishes the site. GitHub Pages is configured under
**Settings → Pages → Deploy from a branch → `main` / (root)**.

The site is served from the `/my-work/` subpath, so **every path must stay
relative** (`assets/…`, not `/assets/…`) or it will 404 once deployed.

## Cloudflare (site + studio tools)

The same repo also deploys to Cloudflare Workers (`wrangler.jsonc`, `worker/index.js`).
There the public site is served as plain static files, and three paths go through
the Worker first:

- `/calendar/` — the client content calendar. Signed-in designer and clients only;
  each client sees only their own posts. Data and uploads in D1, posting through
  Buffer with a server-side key, optional auto-posting every 5 minutes.
- `/admin.html`, `/project-edit.html` — the studio desk, designer only. **Save to
  site** commits through the server's `GITHUB_TOKEN`, so no token in the browser.

Sign-in is Cloudflare Access on those paths. Secrets (`MEDIA_SECRET`,
`BUFFER_TOKEN`, `GITHUB_TOKEN`) are set in the Cloudflare dashboard — never in
this public repo.

On GitHub Pages the calendar still works as a browser-only test copy, and the desk
uses the browser token as before.

## Running locally

The pages fetch `data/projects.json`, so opening the HTML directly with `file://`
won't work. Serve the folder instead:

```bash
python -m http.server 8000
# then open http://localhost:8000
```

## Structure

```
index.html          home
work.html           project index + category filters
services.html       services + process
start.html          the guided project brief
project.html        case-study page  (project.html?id=…)

admin.html          the studio desk — every project, star, reorder
project-edit.html   focused editor for one project's page blocks
js/desk.js          shared draft store for those two

styles.css          the whole design system
shared.js           icon sprite, reveals, sketch animation, project loading
data/projects.json  every project on the site
assets/             logo + project images
```

The look is the **cut-paper zine** theme. Two alternate directions (editorial /
corporate) were explored and live in the working folder outside this repo —
they're deliberately not deployed.

## Projects

`data/projects.json` drives every project grid. Two shapes are supported:

- **External** — has a `url`, so the card links out to Behance.
- **Internal** — has `story` + `gallery`, so the card opens `project.html?id=…`.

```json
{
  "id": "my-project",
  "title": "My Project",
  "category": "Brand Identity",
  "year": "2025",
  "description": "One or two lines shown on the card.",
  "image": "assets/projects/behance/my-project.png",
  "url": "https://www.behance.net/gallery/…"
}
```

## Editing projects — `admin.html`

Run the site locally and open **`/admin.html`**. It lists every project, and lets you:

- **★ star** a project — starred ones show on the home page, the rest stay on `work.html`
- edit the title, category, year, description, image path and Behance link
- reorder, add and delete

It has two ways to publish:

- **Save to site** (recommended) — commits `data/projects.json` straight to the
  repo through the GitHub API. Needs a one-time token (see below). Uploaded images
  go the same way.
- **Download projects.json** — the old manual route: download it, drop it into
  `data/`, commit and push. Kept as a record-keeping / offline fallback.

### Connecting GitHub (one-time)

To use **Save to site** and drag-drop image uploads, connect a token:

1. GitHub → **Settings → Developer settings → Fine-grained personal access tokens
   → Generate new token**.
2. **Repository access → Only select repositories → `my-work`**.
   ⚠️ *Not* "Public repositories (read-only)" — that option can never write.
3. **Permissions → Repository permissions → Contents → Read and write.**
   This is the one that's easy to miss: permissions start at *none*, so you have
   to add Contents explicitly. Without it every save fails with a **403**.
4. Generate, copy, and paste it into the **Connect GitHub** box in the Studio.

Connecting only proves the token can *read* the repo — GitHub doesn't expose a
way to test writes without writing — so if Connect succeeds but Save returns a
403, step 2 or 3 is what's wrong. Fix the token, **Disconnect**, and paste the
new one.

The token lives in your browser only (localStorage) and is **never** committed —
so nothing about it is visible to site visitors. It grants write access to the
repo, so treat it like a password and hit **Disconnect** on a shared machine.
The plumbing is in [`js/github.js`](js/github.js).

Either way, a published change goes live once GitHub Pages rebuilds (~1 min).

### Client previews (unlisted + passcode)

Each project row has a **Client preview** panel for sharing a site with a client
before it's public:

- **Hide from the public site** — sets `unlisted`, so the project drops off the
  home and Work grids but stays in the Studio and reachable by direct link.
- **Live / preview link** — the site's URL (`previewUrl`). If set, `project.html`
  shows a "Visit the live site" button.
- **Passcode** — typing one stores its SHA-256 as `passcodeHash` (the plaintext is
  never saved). **Clear** removes it.

To lock the preview site itself, host it (a separate repo →
`https://crescentbutterfly23.github.io/<repo>/`, or a folder in this one →
`…/my-work/<folder>/`) and drop [`js/gate.js`](js/gate.js) beside its page:

```html
<body class="cb-locked">
  …your page…
  <script src="gate.js" data-hash="…"></script>
</body>
```

Hit **Copy gate snippet** in the Studio to get that `<script>` tag with the hash
filled in, then give the client the passcode separately.

**This is a casual gate, not real security** — GitHub Pages is always public, and
any client-side check can be bypassed with browser dev tools. It keeps a preview
out of casual view; never put anything genuinely sensitive behind it.

## Notes / gotchas

- **No backend.** GitHub Pages is static only. The "Start a project" brief is
  composed into a `mailto:` and sent from the visitor's own mail client.
- Motion respects `prefers-reduced-motion`: sketches render fully drawn and
  static rather than animating.
- Behance cover images are stored in `assets/projects/behance/` rather than
  hotlinked, so the site doesn't depend on Behance staying reachable.

## Credits

Design and code: Natalie Cruz Serrat — [behance.net/crescentbutterfly](https://www.behance.net/crescentbutterfly)

## Sign-in page news

The rotating news beside the client sign-in form is `data/signin-news.json` (English and Spanish; the notes at the top of the file say how to edit it). The panel is `js/signin-news.js` and `js/signin-news.css`; it changes looks only, never how signing in works. The picture behind the news is that brand's own photo, listed under `photos` in the same file by the last part of their sign-in link; a brand with no photo gets its plain color, and the studio's own page shows the ads listed under `studio` instead: a photo and a link per service. The emails that carry a sign-in code (`worker/code-email.js`) use the same file: the code first with a Copy code button (it opens `copy-code.html`, because email apps can't copy by themselves), then one piece of news, and an invitation to Business Hub only for the person in charge at a client who doesn't have it.
