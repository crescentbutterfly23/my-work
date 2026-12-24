// Studio Desk widgets: saves your token the first time, then opens the studio when a widget is tapped.
// Get the token from Studio, on the iPhone widgets page (/desk/widgets.html).
import { Script } from "scripting"
// Dialog, Storage and Safari are globals in Scripting (no import needed)

const SITE = "https://my-work.crescentbutterfly23.workers.dev"

async function askToken() {
  const cur = Storage.get<string>("studioDeskToken")
  const token = await Dialog.prompt({
    title: "Studio Desk widget token",
    message: cur ? "A token is saved. Paste a new one to replace it." : "Paste the token from your studio's iPhone widgets page.",
    placeholder: "token",
    defaultValue: cur ?? "",
  })
  if (token && token.trim()) {
    Storage.set("studioDeskToken", token.trim())
    Storage.remove("studioDeskCache")
    await Dialog.alert({ title: "Saved", message: "Now add a Scripting widget, pick Studio Desk and type post as the parameter." })
  }
}
async function run() {
  const q: any = Script.queryParameters || {}
  if (!q.post && !q.list) { await askToken(); return Script.exit() }
  const page = SITE + "/calendar/post-it.html" + (q.post ? "?post=" + encodeURIComponent(q.post) + "&p=" + encodeURIComponent(q.p || "") : "")
  // your own shortcut "Open Studio" opens the app from the Home Screen; if there isn't one, the page opens in Safari
  let opened = false
  try { opened = await Safari.openURL("shortcuts://x-callback-url/run-shortcut?name=" + encodeURIComponent("Open Studio") + "&x-error=" + encodeURIComponent(page)) } catch (e) {}
  if (!opened) await Safari.openURL(page)
  Script.exit()
}
run()
