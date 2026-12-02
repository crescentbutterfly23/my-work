// Run once in the Scripting app: saves your Studio Desk widget token.
// Get the token from Studio → /desk/widgets.html.
// Dialog, Storage and Script are globals in Scripting (no import needed)

async function run() {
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
    await Dialog.alert({ title: "Saved", message: "Now add a Scripting widget and pick Studio Desk." })
  }
  Script.exit()
}
run()
