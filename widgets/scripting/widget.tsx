// Crescent Butterfly · Studio Desk widgets for the Scripting app.
// Widget parameter (type one):
//   post       what you have to post by hand next, with a countdown. Tap to open it.
//   today      dashboard: counts, this week's chart, what's next
//   week       posts per day for the next 7 days
//   pipeline   everything due in 30 days, by status
//   growth     Instagram: followers, reach, engagement chart  (add a client: "growth velum")
//   next       upcoming scheduled posts
//   review     posts waiting on clients
//   unread     unread client messages
import { Script, Widget, VStack, HStack, Text, Spacer, Link, TimerIntervalLabel } from "scripting"
// Storage and fetch are globals in Scripting (not imports)

const FEED = "https://my-work.crescentbutterfly23.workers.dev/w"
// Paste your token between the quotes (from Studio → /desk/widgets.html).
const TOKEN = ""

/* ---------- brand ---------- */
const CRIMSON = "#BA132F", CORAL = "#F15B6B", BLUSH = "#F9C4D6", INK = "#14100F", PAPER = "#F4ECE2", PAPER2 = "#E9DCCB", MUTE = "#6B5F57", WHITE = "#FFFFFF", SAND = "#CFC4B8", AMBER = "#E0892B"
const HEAD = (size: number) => ({ name: "HelveticaNeue-CondensedBlack", size }) // stands in for Archivo Black
const MONO = (size: number) => ({ name: "Menlo-Bold", size })                   // stands in for Space Mono
const BODY = (size: number, bold = false) => ({ name: bold ? "HelveticaNeue-Bold" : "HelveticaNeue", size })
const PAD = 14

/* ---------- data ---------- */
type Post = { id: string; title: string; client: string; at: string; status: string; platforms: string[] }
type Day = { date: string; label: string; total: number; ready: number; review: number; draft: number }
type Growth = { client: string; handle: string; followers: number; posts: number; reach: number; views: number; interactions: number; engaged: number; profile: number; recent: { at: string; eng: number; reach: number }[] }
type Feed = {
  next: Post[]
  review: { waiting: number; changes: number; items: Post[] }
  unread: { total: number; items: { client: string; topic: string; text: string; at: string }[] }
  today: { posts: Post[]; going: number; toFix: number; toReview: number; unread: number }
  week: Day[]
  pipeline: { idea: number; draft: number; review: number; changes: number; ready: number; published: number }
  growth: Growth[]
}

async function load(): Promise<Feed | string> {
  const token = TOKEN.trim() || Storage.get<string>("studioDeskToken")
  if (!token) return "Tap Add to Scripting on your studio's iPhone widgets page."
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    const r = await fetch(`${FEED}?t=${encodeURIComponent(token)}&tz=${encodeURIComponent(tz)}`)
    if (!r.ok) return r.status === 401 ? "This token was switched off. Tap Add to Scripting again on your studio's widgets page." : "Couldn't reach the studio (" + r.status + ")."
    const d = await r.json() as Feed
    d.week = d.week || []; d.growth = d.growth || []; d.pipeline = d.pipeline || { idea: 0, draft: 0, review: 0, changes: 0, ready: 0, published: 0 }
    Storage.set("studioDeskCache", d)
    return d
  } catch (e) {
    return Storage.get<Feed>("studioDeskCache") ?? "No connection."
  }
}

/* ---------- helpers ---------- */
const k = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1e4 ? Math.round(n / 1e3) + "K" : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K" : String(Math.round(n))
const time = (iso: string) => { const d = new Date(iso); return isNaN(d.getTime()) ? "" : d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) }
const when = (iso: string) => {
  const d = new Date(iso); if (isNaN(d.getTime())) return ""
  if (new Date().toDateString() === d.toDateString()) return "Today " + time(iso)
  if (new Date(Date.now() + 864e5).toDateString() === d.toDateString()) return "Tomorrow " + time(iso)
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) + " " + time(iso)
}
const STATUS_COLOR: Record<string, string> = { "Approved": CRIMSON, "Scheduled": CRIMSON, "Published": INK, "For review": CORAL, "Changes requested": AMBER, "Draft": SAND, "Idea": PAPER2 }
const fam = () => String(Widget.family)
const pick = (d: Feed, who: string) => (who ? d.growth.find((x) => (x.client + " " + x.handle).toLowerCase().includes(who)) : null) || d.growth[0]

/* ---------- building blocks ---------- */
function Badge({ n }: { n: number }) {
  return <Text font={MONO(12)} foregroundStyle={WHITE} padding={{ horizontal: 7, vertical: 3 }} background={n ? CRIMSON : INK}>{String(n)}</Text>
}
function Header({ title, n }: { title: string; n?: number }) {
  return <VStack alignment="leading" spacing={6}>
    <HStack spacing={6}>
      <Text font={HEAD(18)} foregroundStyle={INK} lineLimit={1}>{title.toUpperCase()}</Text>
      <Spacer />
      {n != null ? <Badge n={n} /> : null}
    </HStack>
    <HStack frame={{ height: 2, maxWidth: "infinity" }} background={CRIMSON}><Spacer /></HStack>
  </VStack>
}
function Shell({ children, mark = true }: { children: any; mark?: boolean }) {
  return <VStack alignment="leading" spacing={8} padding={PAD} background={PAPER}
    frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}>
    {children}
    <Spacer />
    {mark ? <HStack><Text font={MONO(7)} foregroundStyle={CRIMSON}>CRESCENT BUTTERFLY</Text><Spacer /></HStack> : null}
  </VStack>
}
// a big number with a small mono label, on a white block (the studio's card look)
function Tile({ value, label, hot = false }: { value: string; label: string; hot?: boolean }) {
  return <VStack alignment="leading" spacing={0} padding={{ horizontal: 8, vertical: 6 }} background={hot ? CRIMSON : WHITE} frame={{ maxWidth: "infinity", alignment: "leading" }}>
    <Text font={HEAD(24)} foregroundStyle={hot ? WHITE : INK}>{value}</Text>
    <Text font={MONO(8)} foregroundStyle={hot ? BLUSH : MUTE} lineLimit={1}>{label.toUpperCase()}</Text>
  </VStack>
}
function Block({ h, color, w }: { h: number; color: string; w?: number }) {
  return h > 0 ? <HStack frame={w ? { width: w, height: h } : { maxWidth: "infinity", height: h }} background={color}><Spacer /></HStack> : null
}
// vertical bars, each made of stacked colour segments
function Bars({ cols, height, labels, mark, showN = true }: { cols: { seg: [number, string][] }[]; height: number; labels?: string[]; mark?: number; showN?: boolean }) {
  const max = Math.max(1, ...cols.map((c) => c.seg.reduce((a, [v]) => a + v, 0)))
  return <HStack alignment="bottom" spacing={5}>
    {cols.map((c, i) => {
      const tot = c.seg.reduce((a, [v]) => a + v, 0)
      return <VStack spacing={2} frame={{ maxWidth: "infinity" }}>
        {showN ? <Text font={MONO(8)} foregroundStyle={tot ? INK : SAND}>{String(tot)}</Text> : null}
        <VStack spacing={0} frame={{ maxWidth: "infinity", height }}>
          <Spacer />
          {tot ? [...c.seg].reverse().map(([v, col]) => <Block h={v ? Math.max(3, Math.round(v / max * height)) : 0} color={col} />) : <Block h={2} color={PAPER2} />}
        </VStack>
        {labels ? <Text font={MONO(8)} foregroundStyle={i === mark ? CRIMSON : MUTE}>{labels[i]}</Text> : null}
      </VStack>
    })}
  </HStack>
}
function Legend({ items }: { items: [string, string][] }) {
  return <HStack spacing={8}>{items.map(([c, l]) => <HStack spacing={3}><Block h={7} w={7} color={c} /><Text font={MONO(7)} foregroundStyle={MUTE}>{l.toUpperCase()}</Text></HStack>)}<Spacer /></HStack>
}
function Item({ top, sub, color }: { top: string; sub: string; color: string }) {
  return <HStack spacing={0} background={WHITE}>
    <Block h={34} w={4} color={color} />
    <VStack alignment="leading" spacing={1} padding={{ horizontal: 8, vertical: 4 }} frame={{ maxWidth: "infinity", alignment: "leading" }}>
      <Text font={BODY(12, true)} foregroundStyle={INK} lineLimit={1}>{top}</Text>
      <Text font={MONO(8)} foregroundStyle={MUTE} lineLimit={1}>{sub.toUpperCase()}</Text>
    </VStack>
  </HStack>
}
function Empty({ text }: { text: string }) { return <Text font={BODY(13)} foregroundStyle={MUTE}>{text}</Text> }

/* ---------- views ---------- */
const weekCols = (d: Feed) => d.week.map((w) => ({ seg: [[w.ready, CRIMSON], [w.review, CORAL], [w.draft, SAND]] as [number, string][] }))
const weekLabels = (d: Feed, n = 2) => d.week.map((w) => w.label.slice(0, n).toUpperCase())
const weekLegend: [string, string][] = [[CRIMSON, "ready"], [CORAL, "review"], [SAND, "draft"]]

function Today({ d }: { d: Feed }) {
  const t = d.today, f = fam()
  if (f === "systemSmall") return <Shell mark={false}>
    <Header title="Today" />
    <Tile value={String(t.going)} label="going out" hot={t.going > 0} />
    <HStack spacing={6}><Tile value={String(t.toReview + t.toFix)} label="review" /><Tile value={String(t.unread)} label="unread" /></HStack>
  </Shell>
  if (f === "systemMedium") return <Shell mark={false}>
    <Header title="Today" />
    <HStack spacing={12} alignment="top">
      <VStack spacing={6} frame={{ width: 118 }}>
        <Tile value={String(t.going)} label="going out" hot={t.going > 0} />
        <HStack spacing={6}><Tile value={String(t.toReview + t.toFix)} label="review" /><Tile value={String(t.unread)} label="unread" /></HStack>
      </VStack>
      <Bars cols={weekCols(d)} height={52} labels={weekLabels(d)} mark={0} />
    </HStack>
  </Shell>
  return <Shell>
    <Header title="Today" />
    <HStack spacing={6}>
      <Tile value={String(t.going)} label="going out" hot={t.going > 0} />
      <Tile value={String(t.toReview + t.toFix)} label="to review" />
      <Tile value={String(t.unread)} label="unread" />
    </HStack>
    <Text font={MONO(8)} foregroundStyle={MUTE}>THIS WEEK</Text>
    <Bars cols={weekCols(d)} height={70} labels={weekLabels(d)} mark={0} />
    <Legend items={weekLegend} />
    {(t.posts.length ? t.posts : d.next).slice(0, 3).map((p) => <Item top={p.title} sub={`${p.client} · ${when(p.at)}`} color={STATUS_COLOR[p.status] || SAND} />)}
  </Shell>
}

function Week({ d }: { d: Feed }) {
  const f = fam(), tot = d.week.reduce((a, w) => a + w.total, 0)
  return <Shell mark={f === "systemLarge"}>
    <Header title={f === "systemSmall" ? "Week" : "Next 7 days"} n={tot} />
    <Bars cols={weekCols(d)} height={f === "systemLarge" ? 190 : f === "systemMedium" ? 58 : 58} labels={weekLabels(d, f === "systemSmall" ? 1 : 2)} mark={0} showN={f !== "systemSmall"} />
    {f !== "systemSmall" ? <Legend items={weekLegend} /> : null}
  </Shell>
}

function Pipeline({ d }: { d: Feed }) {
  const p = d.pipeline, f = fam()
  const rows: [string, number, string][] = [["Ideas", p.idea, PAPER2], ["Drafts", p.draft, SAND], ["Review", p.review, CORAL], ["Changes", p.changes, AMBER], ["Ready", p.ready, CRIMSON]]
  if (f === "systemSmall") return <Shell mark={false}>
    <Header title="Pipeline" />
    {rows.slice(1).map(([l, n, c]) => <HStack spacing={6}><Block h={10} w={10} color={c} /><Text font={MONO(9)} foregroundStyle={INK}>{l.toUpperCase()}</Text><Spacer /><Text font={HEAD(15)} foregroundStyle={INK}>{String(n)}</Text></HStack>)}
  </Shell>
  return <Shell mark={f === "systemLarge"}>
    <Header title="Pipeline · 30 days" n={rows.reduce((a, r) => a + r[1], 0)} />
    <Bars cols={rows.map(([, n, c]) => ({ seg: [[n, c]] as [number, string][] }))} height={f === "systemLarge" ? 170 : 52} labels={rows.map(([l]) => l.toUpperCase().slice(0, f === "systemLarge" ? 8 : 5))} />
    {f === "systemLarge" ? <Tile value={String(p.published)} label="published · last 30 days" hot /> : null}
  </Shell>
}

function GrowthView({ d, who }: { d: Feed; who: string }) {
  const f = fam(), g = pick(d, who)
  if (!g) return <Shell><Header title="Growth" /><Empty text="Connect an Instagram account in Settings to see numbers here." /></Shell>
  const eng = g.recent.map((r) => ({ seg: [[r.eng, CRIMSON]] as [number, string][] }))
  const rate = g.reach ? Math.round(g.interactions / g.reach * 1000) / 10 : 0
  if (f === "systemSmall") return <Shell mark={false}>
    <Header title={g.client || "Growth"} />
    <Text font={HEAD(34)} foregroundStyle={CRIMSON}>{k(g.followers)}</Text>
    <Text font={MONO(8)} foregroundStyle={MUTE} lineLimit={1}>FOLLOWERS</Text>
    {eng.length ? <Bars cols={eng} height={26} showN={false} /> : null}
  </Shell>
  if (f === "systemMedium") return <Shell mark={false}>
    <Header title={g.client || "Growth"} />
    <HStack spacing={12} alignment="top">
      <VStack alignment="leading" spacing={0} frame={{ width: 104 }}>
        <Text font={HEAD(34)} foregroundStyle={CRIMSON}>{k(g.followers)}</Text>
        <Text font={MONO(8)} foregroundStyle={MUTE}>FOLLOWERS</Text>
        <Text font={MONO(8)} foregroundStyle={INK} padding={{ top: 6 }}>{k(g.reach)} REACH · 28D</Text>
      </VStack>
      <VStack alignment="leading" spacing={3}>
        <Text font={MONO(7)} foregroundStyle={MUTE}>ENGAGEMENT · LAST {g.recent.length} POSTS</Text>
        {eng.length ? <Bars cols={eng} height={52} showN={false} /> : <Empty text="No posts yet." />}
      </VStack>
    </HStack>
  </Shell>
  return <Shell>
    <Header title={g.client || "Growth"} />
    <HStack alignment="bottom" spacing={8}>
      <Text font={HEAD(48)} foregroundStyle={CRIMSON}>{k(g.followers)}</Text>
      <Text font={MONO(9)} foregroundStyle={MUTE} padding={{ bottom: 8 }} lineLimit={1}>FOLLOWERS · @{g.handle.toUpperCase()}</Text>
    </HStack>
    <HStack spacing={6}>
      <Tile value={k(g.reach)} label="reach · 28d" />
      <Tile value={k(g.interactions)} label="interactions" />
      <Tile value={rate + "%"} label="eng. rate" hot />
    </HStack>
    <Text font={MONO(8)} foregroundStyle={MUTE}>ENGAGEMENT · LAST {g.recent.length} POSTS</Text>
    {eng.length ? <Bars cols={eng} height={110} showN={false} /> : <Empty text="No posts yet." />}
  </Shell>
}

function List({ d, kind }: { d: Feed; kind: string }) {
  const f = fam(), max = f === "systemLarge" ? 6 : f === "systemMedium" ? 2 : 1
  const T: Record<string, string> = { next: "Next posts", review: "To review", unread: "Unread" }
  const E: Record<string, string> = { next: "Nothing scheduled.", review: "All caught up ✓", unread: "No new messages ✓" }
  const n = kind === "next" ? d.next.length : kind === "review" ? d.review.waiting + d.review.changes : d.unread.total
  const items = kind === "next" ? d.next.map((p) => ({ top: p.title, sub: `${p.client} · ${when(p.at)}`, color: CRIMSON }))
    : kind === "review" ? d.review.items.map((p) => ({ top: p.title, sub: `${p.client} · ${p.status === "Changes requested" ? "changes requested" : "waiting on client"}`, color: STATUS_COLOR[p.status] || CORAL }))
    : d.unread.items.map((m) => ({ top: m.client || m.topic, sub: m.text, color: CORAL }))
  if (f === "systemSmall" && items.length) return <Shell mark={false}>
    <Header title={T[kind]} n={n} />
    <Text font={BODY(15, true)} foregroundStyle={INK} lineLimit={2}>{items[0].top}</Text>
    <Text font={MONO(8)} foregroundStyle={MUTE} lineLimit={2}>{items[0].sub.toUpperCase()}</Text>
  </Shell>
  // when the list is short, the rest of the widget shows the week so it never looks empty
  return <Shell mark={f !== "systemSmall"}>
    <Header title={T[kind]} n={n} />
    {items.length ? items.slice(0, max).map((r) => <Item top={r.top} sub={r.sub} color={r.color} />) : <Empty text={E[kind]} />}
    {f === "systemLarge" && items.length < 4 ? <VStack alignment="leading" spacing={6}>
      <Text font={MONO(8)} foregroundStyle={MUTE}>NEXT 7 DAYS</Text>
      <Bars cols={weekCols(d)} height={items.length ? 90 : 150} labels={weekLabels(d)} mark={0} />
      <Legend items={weekLegend} />
    </VStack> : null}
  </Shell>
}

/* ---------- post by hand: what won't go out by itself, soonest first ---------- */
const NET: Record<string, string> = { instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", linkedin: "LinkedIn", threads: "Threads", pinterest: "Pinterest", youtube: "YouTube", x: "X", twitter: "X", bluesky: "Bluesky" }
type Hand = { id: string; title: string; client: string; at: string; left: string[] }
function byHand(d: Feed): Hand[] {
  const seen: Record<string, boolean> = {}, out: Hand[] = []
  for (const p of [...(d.today.posts || []), ...d.next]) {
    if (!p.id || seen[p.id] || p.status === "Published" || !["Approved", "Scheduled"].includes(p.status)) continue
    seen[p.id] = true
    // a client with Instagram connected posts there and on Facebook without help; every other network is by hand
    const own = d.growth.some((g) => g.client === p.client), left = (p.platforms || []).filter((k) => !(own && ["instagram", "facebook"].includes(k)))
    if (left.length) out.push({ id: p.id, title: p.title, client: p.client, at: p.at, left })
  }
  return out.sort((a, b) => +new Date(a.at) - +new Date(b.at))
}
// a tap runs index.tsx, which opens the Studio app; without the "Open Studio" shortcut it opens this very post in Safari
const tap = (h?: Hand) => Script.createRunSingleURLScheme(Script.name, h ? { post: h.id, p: h.left.join(",") } : { list: "1" })
// the iPhone runs this clock by itself. More than a day away it shows the days instead.
function Clock({ at, font, color }: { at: string; font: any; color: string }) {
  const to = new Date(at), ms = to.getTime() - Date.now()
  if (ms <= 0) return <Text font={font} foregroundStyle={color} lineLimit={1}>{ms > -9e5 ? "NOW" : "LATE"}</Text>
  if (ms >= 864e5) return <Text font={font} foregroundStyle={color} lineLimit={1}>{`${Math.floor(ms / 864e5)}D ${Math.floor(ms % 864e5 / 36e5)}H`}</Text>
  return <TimerIntervalLabel from={new Date()} to={to} countsDown font={font} monospacedDigit foregroundStyle={color} lineLimit={1} />
}
function PostNext({ d }: { d: Feed }) {
  const f = fam(), L = byHand(d), a = L[0], nets = (h: Hand) => h.left.map((k) => NET[k] || k).join(", ")
  if (!a) return <Shell><Header title="Post by hand" n={0} /><Empty text="Nothing to post by hand." /></Shell>
  const big = <VStack alignment="leading" spacing={3} padding={{ horizontal: 10, vertical: 8 }} background={CRIMSON} frame={{ maxWidth: "infinity", alignment: "leading" }}>
    <Clock at={a.at} font={HEAD(f === "systemSmall" ? 28 : 34)} color={WHITE} />
    <Text font={BODY(f === "systemSmall" ? 13 : 15, true)} foregroundStyle={WHITE} lineLimit={f === "systemSmall" ? 2 : 1}>{a.title}</Text>
    <Text font={MONO(8)} foregroundStyle={BLUSH} lineLimit={1}>{`${a.client} · ${nets(a)}`.toUpperCase()}</Text>
  </VStack>
  if (f === "systemSmall") return <Shell mark={false}><Header title="Post" n={L.length} />{big}</Shell>
  const row = (h: Hand) => <Link url={tap(h)}><HStack spacing={0} background={WHITE}>
    <Block h={34} w={4} color={CRIMSON} />
    <VStack alignment="leading" spacing={1} padding={{ horizontal: 8, vertical: 4 }} frame={{ maxWidth: "infinity", alignment: "leading" }}>
      <Text font={BODY(12, true)} foregroundStyle={INK} lineLimit={1}>{h.title}</Text>
      <Text font={MONO(8)} foregroundStyle={MUTE} lineLimit={1}>{`${h.client} · ${nets(h)}`.toUpperCase()}</Text>
    </VStack>
    <HStack padding={{ trailing: 8 }} frame={{ width: 74, alignment: "trailing" }}><Clock at={h.at} font={MONO(11)} color={CRIMSON} /></HStack>
  </HStack></Link>
  return <Shell mark={f === "systemLarge"}>
    <Header title="Post by hand" n={L.length} />
    <Link url={tap(a)}>{big}</Link>
    {L.slice(1, f === "systemLarge" ? 5 : 2).map(row)}
  </Shell>
}

/* ---------- Lock Screen ---------- */
function Lock({ d, kind, who }: { d: Feed; kind: string; who: string }) {
  const f = fam(), g = pick(d, who)
  if (kind === "post") {
    const L = byHand(d), a = L[0]
    if (f === "accessoryCircular") return <VStack spacing={0}><Text font={HEAD(24)}>{String(L.length)}</Text><Text font={MONO(8)}>to post</Text></VStack>
    if (f === "accessoryInline") return <Text>{a ? `Post ${when(a.at)}: ${a.title}` : "Nothing to post"}</Text>
    return <VStack alignment="leading" spacing={1}>
      {a ? <Clock at={a.at} font={HEAD(18)} color={WHITE} /> : <Text font={HEAD(14)}>POST BY HAND</Text>}
      <Text font={BODY(12, true)} lineLimit={1}>{a ? a.title : "Nothing to post"}</Text>
      {a ? <Text font={MONO(9)} lineLimit={1}>{a.left.map((k) => NET[k] || k).join(", ").toUpperCase()}</Text> : null}
    </VStack>
  }
  const n = kind === "next" ? d.next.length : kind === "review" ? d.review.waiting + d.review.changes : kind === "unread" ? d.unread.total
    : kind === "week" ? d.week.reduce((a, w) => a + w.total, 0) : kind === "pipeline" ? d.pipeline.review + d.pipeline.changes : kind === "growth" ? (g ? g.followers : 0) : d.today.going
  const label = kind === "growth" ? "followers" : kind === "pipeline" ? "review" : kind === "today" ? "today" : kind
  if (f === "accessoryCircular") return <VStack spacing={0}><Text font={HEAD(kind === "growth" ? 18 : 24)}>{k(n)}</Text><Text font={MONO(8)}>{label}</Text></VStack>
  if (f === "accessoryInline") return <Text>{`${label}: ${k(n)}`}</Text>
  if (kind === "week" || kind === "today") return <VStack alignment="leading" spacing={2}>
    <Text font={HEAD(13)}>{kind === "today" ? `TODAY · ${d.today.going} GOING OUT` : `WEEK · ${n} POSTS`}</Text>
    <Bars cols={d.week.map((w) => ({ seg: [[w.total, WHITE]] as [number, string][] }))} height={22} labels={weekLabels(d, 1)} showN={false} />
  </VStack>
  if (kind === "growth" && g) return <VStack alignment="leading" spacing={2}>
    <Text font={HEAD(13)}>{`${k(g.followers)} FOLLOWERS`}</Text>
    <Bars cols={g.recent.map((r) => ({ seg: [[r.eng, WHITE]] as [number, string][] }))} height={26} showN={false} />
  </VStack>
  const first = kind === "next" ? d.next[0] && { top: d.next[0].title, sub: when(d.next[0].at) } : kind === "review" ? d.review.items[0] && { top: d.review.items[0].title, sub: d.review.items[0].client }
    : kind === "unread" ? d.unread.items[0] && { top: d.unread.items[0].client, sub: d.unread.items[0].text } : null
  return <VStack alignment="leading" spacing={1}>
    <Text font={HEAD(14)}>{`${label.toUpperCase()} · ${k(n)}`}</Text>
    {first ? <Text font={BODY(12, true)} lineLimit={1}>{first.top}</Text> : <Text font={BODY(12)}>All clear</Text>}
    {first ? <Text font={MONO(9)} lineLimit={1}>{String(first.sub).toUpperCase()}</Text> : null}
  </VStack>
}

/* ---------- run ---------- */
async function run() {
  try {
    const raw = String(Widget.parameter || "").trim().toLowerCase(), [first, ...rest] = raw.split(/\s+/)
    const kind = ["post", "today", "week", "pipeline", "growth", "next", "review", "unread"].includes(first) ? first : "today", who = rest.join(" ")
    const d = await load()
    if (typeof d === "string") { Widget.present(<Shell><Header title="Studio Desk" /><Empty text={d} /></Shell>); return }
    if (fam().startsWith("accessory")) { Widget.present(<VStack widgetURL={kind === "post" ? tap(byHand(d)[0]) : tap()}><Lock d={d} kind={kind} who={who} /></VStack>); return }
    if (kind === "post") {
      // look again when the next one is due, or in half an hour
      const a = byHand(d)[0], due = a ? new Date(a.at).getTime() : 0, soon = due > Date.now() ? Math.min(due + 5e3, Date.now() + 18e5) : Date.now() + 9e5
      Widget.present(<VStack widgetURL={tap(a)} frame={{ maxWidth: "infinity", maxHeight: "infinity" }}><PostNext d={d} /></VStack>, { policy: "after", date: new Date(soon) } as any); return
    }
    Widget.present(kind === "today" ? <Today d={d} /> : kind === "week" ? <Week d={d} /> : kind === "pipeline" ? <Pipeline d={d} /> : kind === "growth" ? <GrowthView d={d} who={who} /> : <List d={d} kind={kind} />)
  } catch (e) {
    Widget.present(<VStack padding={12}><Text font={14}>Studio Desk error</Text><Text font={11}>{String(e)}</Text></VStack>)
  }
}
run()
