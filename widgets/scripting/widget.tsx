// Studio Desk widgets for the Scripting app.
// Widget parameter: next | review | unread | today   (default: today)
// Sizes: small, medium, large, and Lock Screen (circular, rectangular, inline).
import { Widget, VStack, HStack, Text, Spacer } from "scripting"
// Storage, fetch, Dialog and Script are globals in Scripting (not imports)

const FEED = "https://my-work.crescentbutterfly23.workers.dev/w"
// Paste your token between the quotes (from Studio → /desk/widgets.html). Used when the token box wasn't saved.
const TOKEN = ""
const CRIMSON = "#BA132F", INK = "#14100F", PAPER = "#F4ECE2", MUTE = "#6B5F57", BLUSH = "#F9C4D6", WHITE = "#FFFFFF"
// Crescent Butterfly type on iPhone: a condensed black face for headings (stands in for Archivo Black),
// Menlo Bold for the mono labels (stands in for Space Mono)
const HEAD = (size: number) => ({ name: "HelveticaNeue-CondensedBlack", size })
const MONO = (size: number) => ({ name: "Menlo-Bold", size })
const BODY = (size: number, bold = false) => ({ name: bold ? "HelveticaNeue-Bold" : "HelveticaNeue", size })

type Post = { title: string; client: string; at: string; status: string; platforms: string[] }
type Feed = {
  updated: string; link: string
  next: Post[]
  review: { waiting: number; changes: number; items: Post[] }
  unread: { total: number; items: { client: string; topic: string; text: string; at: string }[] }
  today: { date: string; posts: Post[]; going: number; toFix: number; toReview: number; unread: number }
}

const when = (iso: string) => {
  const d = new Date(iso); if (isNaN(d.getTime())) return ""
  const today = new Date().toDateString() === d.toDateString()
  const t = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
  return today ? t : d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }) + " · " + t
}

async function load(): Promise<Feed | string> {
  const token = TOKEN.trim() || Storage.get<string>("studioDeskToken")
  if (!token) return "Open the Studio Desk script once and paste your token."
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    const r = await fetch(`${FEED}?t=${encodeURIComponent(token)}&tz=${encodeURIComponent(tz)}`)
    if (!r.ok) return r.status === 401 ? "Token no longer works. Paste the new one." : "Couldn't reach the studio (" + r.status + ")."
    const d = await r.json() as Feed
    Storage.set("studioDeskCache", d)
    return d
  } catch (e) {
    return Storage.get<Feed>("studioDeskCache") ?? "No connection."
  }
}

// HEADLINE in caps with a crimson count chip, like the studio's section headers
function Title({ text, count }: { text: string; count?: number }) {
  return <HStack spacing={6}>
    <Text font={HEAD(17)} foregroundStyle={INK} lineLimit={1}>{text.toUpperCase()}</Text>
    <Spacer />
    {count != null ? <Text font={MONO(12)} foregroundStyle={WHITE} padding={{ horizontal: 6, vertical: 2 }} background={count ? CRIMSON : INK}>{String(count)}</Text> : null}
  </HStack>
}

// a white card with a thick ink border and a hard offset shadow (the studio's .btn / card look)
function Box({ children }: { children: any }) {
  return <VStack alignment="leading" spacing={1} padding={{ horizontal: 7, vertical: 5 }}
    frame={{ maxWidth: "infinity", alignment: "leading" }} background={WHITE}>{children}</VStack>
}

function Row({ top, sub }: { top: string; sub: string }) {
  return <Box>
    <Text font={BODY(13, true)} foregroundStyle={INK} lineLimit={1}>{top}</Text>
    <Text font={MONO(9)} foregroundStyle={MUTE} lineLimit={1}>{sub.toUpperCase()}</Text>
  </Box>
}

// paper background, crimson rule under the title, small wordmark at the bottom
function Card({ children, brand = true }: { children: any; brand?: boolean }) {
  return <VStack alignment="leading" spacing={7} padding={2} background={PAPER}
    frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}>
    {children}
    <Spacer />
    {brand ? <Text font={MONO(8)} foregroundStyle={CRIMSON}>CRESCENT BUTTERFLY</Text> : null}
  </VStack>
}

function rows(kind: string, d: Feed) {
  if (kind === "next") return d.next.map((p) => ({ top: p.title, sub: `${p.client} · ${when(p.at)}` }))
  if (kind === "review") return d.review.items.map((p) => ({ top: p.title, sub: `${p.client} · ${p.status === "Changes requested" ? "Changes requested" : "Waiting on client"}` }))
  if (kind === "unread") return d.unread.items.map((m) => ({ top: m.client || m.topic, sub: m.text }))
  return d.today.posts.map((p) => ({ top: p.title, sub: `${p.client} · ${when(p.at)} · ${p.status}` }))
}
const TITLES: Record<string, string> = { next: "Next posts", review: "To review", unread: "Unread", today: "Today" }
const count = (kind: string, d: Feed) =>
  kind === "next" ? d.next.length : kind === "review" ? d.review.waiting + d.review.changes : kind === "unread" ? d.unread.total : d.today.posts.length
const EMPTY: Record<string, string> = { next: "Nothing scheduled.", review: "All caught up.", unread: "No new messages.", today: "Nothing going out today." }

function View({ d, kind }: { d: Feed | string; kind: string }) {
  const fam = Widget.family
  if (typeof d === "string") {
    if (fam === "accessoryCircular") return <Text font={HEAD(22)}>!</Text>
    return <Card><Title text="Studio Desk" /><Rule /><Text font={BODY(12)} foregroundStyle={MUTE}>{d}</Text></Card>
  }
  const n = count(kind, d), list = rows(kind, d)

  // Lock Screen
  if (fam === "accessoryCircular") return <VStack spacing={0}>
    <Text font={HEAD(24)}>{String(n)}</Text>
    <Text font={MONO(8)}>{kind === "next" ? "next" : kind === "review" ? "review" : kind === "unread" ? "unread" : "today"}</Text>
  </VStack>
  if (fam === "accessoryInline") return <Text>{`${TITLES[kind]}: ${list[0] ? list[0].top : EMPTY[kind]}`}</Text>
  if (fam === "accessoryRectangular") return <VStack alignment="leading" spacing={1}>
    <Text font={HEAD(15)}>{`${TITLES[kind].toUpperCase()} · ${n}`}</Text>
    {list[0] ? <Text font={BODY(12, true)} lineLimit={1}>{list[0].top}</Text> : <Text font={BODY(12)}>{EMPTY[kind]}</Text>}
    {list[0] ? <Text font={MONO(9)} lineLimit={1}>{list[0].sub.toUpperCase()}</Text> : null}
  </VStack>

  // Today, small: three numbers
  if (kind === "today" && fam === "systemSmall") return <Card>
    <Title text="Today" />
    <Rule />
    <Stat label="going out" value={d.today.going} />
    <Stat label="to review" value={d.today.toReview + d.today.toFix} />
    <Stat label="unread" value={d.today.unread} />
  </Card>

  const max = fam === "systemLarge" ? 5 : fam === "systemMedium" ? 2 : 1
  return <Card brand={fam !== "systemSmall" || !list.length}>
    <Title text={TITLES[kind]} count={n} />
    <Rule />
    {list.length ? list.slice(0, max).map((r) => <Row top={r.top} sub={r.sub} />) : <Text font={BODY(13)} foregroundStyle={MUTE}>{EMPTY[kind]}</Text>}
  </Card>
}

function Stat({ label, value }: { label: string; value: number }) {
  return <HStack spacing={7}>
    <Text font={HEAD(24)} foregroundStyle={value ? CRIMSON : INK}>{String(value)}</Text>
    <Text font={MONO(9)} foregroundStyle={MUTE}>{label.toUpperCase()}</Text>
  </HStack>
}

// the crimson line under every heading
function Rule() { return <HStack frame={{ height: 2, maxWidth: "infinity" }} background={CRIMSON}><Spacer /></HStack> }

async function run() {
  try {
    const kind = ["next", "review", "unread", "today"].includes(String(Widget.parameter || "").trim().toLowerCase())
      ? String(Widget.parameter).trim().toLowerCase() : "today"
    const d = await load()
    Widget.present(<View d={d} kind={kind} />)
  } catch (e) {
    // show what went wrong on the widget itself, instead of Scripting's "Set Up Widget" card
    Widget.present(<VStack padding={8}><Text font={14}>Studio Desk error</Text><Text font={11}>{String(e)}</Text></VStack>)
  }
}
run()
