# Install studio-store on the TerraMaster

studio-store keeps a copy of the studio's data and uploads in the **studio** shared folder.
It runs next to `cloudflared` in the same Container Manager project, so the tunnel can find it by name.
It never opens a port on the NAS or your router.

## Before you start
- The `cloudflared` project in Container Manager is running and the tunnel shows **Healthy** in Cloudflare (Networking → Tunnels).
- You have **SERVER_KEY** saved in your password manager (the same value you added to the Worker).

## Part 1: Put the program file on the NAS
1. On your Mac, find `server.mjs` in this folder (`my-work/nas/studio-store/server.mjs`).
2. On the NAS, open **File Manager**.
3. Open the **docker** shared folder, then the **studio** folder inside it.
   If `studio` isn't there, click **New Folder** and name it `studio` (all lowercase).
4. Drag `server.mjs` from Finder into that folder (or click **Upload** and pick it).
5. Check that you now see `docker/studio/server.mjs`.

## Part 2: Add studio-store to the cloudflared project
1. Open **Container Manager → Projects** and click the **cloudflared** project.
2. Click **Stop**, then **Edit** (the YAML box opens with your tunnel setup).
3. Click at the very **end** of the last line (`restart: always`) and press **Return** to start a new line.
4. Paste this block. It must line up with `cloudflared:` above it (2 spaces at the start of `studio-store:`):

```yaml
  studio-store:
    image: node:22-alpine
    container_name: studio-store
    command: node /app/server.mjs
    restart: always
    environment:
      SERVER_KEY: PASTE_SERVER_KEY_HERE
    volumes:
      - /Volume1/docker/studio:/app:ro
      - /Volume1/studio:/data
```

5. Double-click `PASTE_SERVER_KEY_HERE` and paste your **SERVER_KEY** from the password manager over it.
6. Check the whole box looks like this (your token and key in place of the dots):

```yaml
services:
  cloudflared:
    image: cloudflare/cloudflared:latest
    command: tunnel --no-autoupdate run --token eyJh…
    restart: always
  studio-store:
    image: node:22-alpine
    ...
```

7. Click **Verify YAML**. If it passes, click **Apply**, then **Start**.

## Part 3: Check it's running
1. In the project, both containers, **cloudflared** and **studio-store**, should say **Running**.
2. Click **studio-store → Logs**. You should see a line like `studio-store 1.1.0 on :8080, data in /data`.
   - If it says `SERVER_KEY is missing or shorter than 32 characters`, the key didn't paste. Edit the YAML again.
   - If it says it can't find `/app/server.mjs`, the file isn't in `docker/studio` (Part 1).
3. In Cloudflare, the tunnel should still be **Healthy**.

Then do Part 1 of the Server 3 card (create the VPC Service) and comment the Service ID on it.

## Never
- Don't paste SERVER_KEY or the tunnel token into chat or Trello. Hide them in screenshots.
- Don't add a `ports:` line. The tunnel reaches studio-store privately; a port would open it to your home network.

## Updating to 1.7 (the trash)
Same steps as 1.2 below; the logs should then say `studio-store 1.7.0`.
Deleted files, and deleted posts, templates, pages and other work, go to `trash/` in the **studio** shared folder until someone empties it on the Storage page.
"Delete my data" never uses the trash: those files and records go for good.

## Updating to 1.6 (deleting and comparing files)
Same steps as 1.2 below; the logs should then say `studio-store 1.6.0`.
Until this is done, "Delete my data" and the Storage page can't remove files: they wait and say the server needs this update.

## Updating to 1.3 (Mockup Builder license files)
Same steps as 1.2 below; the logs should then say `studio-store 1.3.0`.

## Updating to 1.2 (Mockup Builder)
Version 1.2 adds the mockup PSD storage in the **studio** shared folder under `mockups/library/`.
1. On your Mac, find the new `server.mjs` in this folder.
2. On the NAS, open **File Manager → docker → studio** and drag it in, choosing **Overwrite**.
3. Open **Container Manager → Containers**, click **studio-store**, then **Restart**.
4. Check the logs say `studio-store 1.2.0`.
Nothing else changes: same key, same tunnel, no new ports.

## Checking the server against Cloudflare (copy-compare)
`copy-compare.mjs` runs on your Mac and checks that every record and file on Cloudflare is also on the TerraMaster, by checksum.
It never deletes anything. Don't run it with `--copy` until you've read a report without it.
The database can't be used while it's being exported, so pick a quiet time.
1. Export the Cloudflare database to a private folder, outside this repository: `npx wrangler d1 export my-work --remote --output ~/Desktop/studio-check/cloudflare.sql`
2. Turn it into a database file: `sqlite3 ~/Desktop/studio-check/cloudflare.sqlite < ~/Desktop/studio-check/cloudflare.sql`
3. In Finder, connect to the **studio** shared folder (Go → Connect to Server).
4. `node nas/studio-store/copy-compare.mjs --from ~/Desktop/studio-check/cloudflare.sqlite --to /Volumes/studio --report ~/Desktop/studio-check/report`
5. Read `report.md`. Then delete the exported files: they hold every client's data and the app's sign-in keys.
