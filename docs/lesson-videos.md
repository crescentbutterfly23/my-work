# Where lesson videos live

**Use unlisted YouTube videos, embedded in the lesson.** It costs nothing, needs no payment card, adjusts quality to the phone's connection and uses none of our Cloudflare allowance.

| Option | Free? | Why / why not |
|---|---|---|
| **Unlisted YouTube** | Yes | Picked. Anyone with the link can watch, so nothing private goes in a lesson video. |
| Cloudflare R2 | 10 GB a month | Private and unbranded, but needs a payment card on file and bills past the free amount. No automatic quality. |
| Google Drive | Within your storage | Made for sharing files, not for streaming lessons to many people. |
| D1 (where uploads go now) | 5 GB in total | Shared with all client data. Video would fill it. |
| Studio server (TerraMaster) | Yes | Keep the originals here. Playback would depend on the studio's internet. |

## How to add one
1. Upload it to YouTube. Set visibility to **Unlisted** and leave **Allow embedding** on.
2. Studio > Video academy > Courses > open the lesson > **Edit** > paste the link > save.
3. Keep the original file on the TerraMaster.

## Keep it neutral for clients
YouTube shows the channel's name and picture on the player. Use a separate channel with a plain name (for example "Video lessons") and no studio logo. Say nothing in the video that belongs to one client.

The page loads the video from `youtube-nocookie.com`, and only after someone presses play. The Studio stores just the video's ID, so nothing else can be embedded.

## If this changes
If lessons ever have to be private, move them to R2. At 100 MB each, 10 GB holds about 100 lessons.

Sources, checked 2026-12-22: [R2 pricing](https://developers.cloudflare.com/r2/pricing/), [R2 needs a payment method](https://developers.cloudflare.com/changelog/post/2026-11-25-activate-pay-as-you-go-cli-mcp/), [D1 limits](https://developers.cloudflare.com/workers/platform/pricing/), [YouTube unlisted videos](https://support.google.com/youtube/answer/157177).
