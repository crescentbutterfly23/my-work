// Studio Desk widgets for the Scripting app.
// Widget parameter: next | review | unread | today   (default: today)
// Sizes: small, medium, large, and Lock Screen (circular, rectangular, inline).
import { Widget, VStack, HStack, Text, Spacer, Image, Storage, fetch } from "scripting"

const FEED = "https://my-work.crescentbutterfly23.workers.dev/w"
const CRIMSON = "#BA132F", INK = "#14100F", PAPER = "#F4ECE2", MUTE = "#6B5F57"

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
  const token = Storage.get<string>("studioDeskToken")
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

function Title({ text, count }: { text: string; count?: number }) {
  return <HStack>
    <Text font={{ size: 13, name: "system-bold" }} foregroundStyle={CRIMSON}>{text}</Text>
    <Spacer />
    {count != null ? <Text font={{ size: 13, name: "system-bold" }} foregroundStyle={INK}>{String(count)}</Text> : null}
  </HStack>
}

function Row({ top, sub }: { top: string; sub: string }) {
  return <VStack alignment="leading" spacing={1}>
    <Text font={{ size: 13, name: "system-semibold" }} foregroundStyle={INK} lineLimit={1}>{top}</Text>
    <Text font={{ size: 11 }} foregroundStyle={MUTE} lineLimit={1}>{sub}</Text>
  </VStack>
}

function Card({ children }: { children: any }) {
  return <VStack alignment="leading" spacing={6} padding={2} widgetBackground={PAPER}
    frame={{ maxWidth: "infinity", maxHeight: "infinity", alignment: "topLeading" }}>{children}</VStack>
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
    if (fam === "accessoryCircular") return <Text font={{ size: 20, name: "system-bold" }}>!</Text>
    return <Card><Title text="Studio Desk" /><Text font={{ size: 12 }} foregroundStyle={MUTE}>{d}</Text></Card>
  }
  const n = count(kind, d), list = rows(kind, d)

  // Lock Screen
  if (fam === "accessoryCircular") return <VStack spacing={0}>
    <Text font={{ size: 22, name: "system-bold" }}>{String(n)}</Text>
    <Text font={{ size: 9 }}>{kind === "next" ? "next" : kind === "review" ? "review" : kind === "unread" ? "unread" : "today"}</Text>
  </VStack>
  if (fam === "accessoryInline") return <Text>{`${TITLES[kind]}: ${list[0] ? list[0].top : EMPTY[kind]}`}</Text>
  if (fam === "accessoryRectangular") return <VStack alignment="leading" spacing={1}>
    <Text font={{ size: 13, name: "system-bold" }}>{`${TITLES[kind]} · ${n}`}</Text>
    {list[0] ? <Text font={{ size: 12 }} lineLimit={1}>{list[0].top}</Text> : <Text font={{ size: 12 }}>{EMPTY[kind]}</Text>}
    {list[0] ? <Text font={{ size: 11 }} lineLimit={1}>{list[0].sub}</Text> : null}
  </VStack>

  // Today, small: three numbers
  if (kind === "today" && fam === "systemSmall") return <Card>
    <Title text="Today" />
    <Stat label="going out" value={d.today.going} />
    <Stat label="to review" value={d.today.toReview + d.today.toFix} />
    <Stat label="unread" value={d.today.unread} />
  </Card>

  const max = fam === "systemLarge" ? 6 : fam === "systemMedium" ? 2 : 1
  return <Card>
    <Title text={TITLES[kind]} count={n} />
    {list.length ? list.slice(0, max).map((r) => <Row top={r.top} sub={r.sub} />) : <Text font={{ size: 12 }} foregroundStyle={MUTE}>{EMPTY[kind]}</Text>}
    <Spacer />
  </Card>
}

function Stat({ label, value }: { label: string; value: number }) {
  return <HStack spacing={6}>
    <Text font={{ size: 22, name: "system-bold" }} foregroundStyle={value ? CRIMSON : INK}>{String(value)}</Text>
    <Text font={{ size: 12 }} foregroundStyle={MUTE}>{label}</Text>
  </HStack>
}

async function run() {
  const kind = ["next", "review", "unread", "today"].includes(String(Widget.parameter || "").trim().toLowerCase())
    ? String(Widget.parameter).trim().toLowerCase() : "today"
  const d = await load()
  Widget.present(<View d={d} kind={kind} />, { policy: "after", date: new Date(Date.now() + 15 * 60 * 1000) })
}
run()
