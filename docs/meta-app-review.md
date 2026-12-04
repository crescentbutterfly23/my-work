# Meta App Review: Crescent Butterfly Studio (app 1441337141403103)

Status on 2026-12-03: nothing submitted yet. Meta says the app can be submitted. Business verification passes, it has a privacy policy and a data deletion URL, the app icon is set, the category is Business, and Compliance shows no problems.

## Permissions to request (Advanced Access)
These come from the "Connect Instagram" button. It uses Meta's Instagram sign-in (`META_IG_CONFIG_ID`), which is set up for the Instagram use case.

| Permission | What the Studio does with it (code in `worker/index.js`) |
|---|---|
| instagram_business_basic | Reads the connected account's username, profile picture, follower count and its posts and stories, so the dashboard can show them. |
| instagram_business_content_publish | Publishes posts, carousels, reels and stories the client approved, at the scheduled time (`/media`, then `/media_publish`). |
| instagram_business_manage_insights | Reads reach, views, saves, shares and profile views for the account, its posts and its stories (`/insights`). |
| instagram_business_manage_comments | Shows comments on the client's posts and posts the replies the client writes (`/comments`, `/replies`). It also checks for the keyword the client picked. |
| instagram_business_manage_messages | Sends one private reply to someone who comments the client's chosen keyword, for example "comment GUIDE" (`/messages`, with `recipient.comment_id`). |

Left out on purpose: `business_management` and `pages_manage_metadata` (the code never calls them), and the Facebook Page permissions (`pages_*`, `instagram_basic`/`instagram_content_publish` etc.) for the second "Instagram & Facebook Page" button. Posting to Facebook Pages needs the separate "Manage everything on your Page" use case and a separate review. Until that review is done, the Facebook Page button only works for people who have a role on the app.

## Usage notes (paste one into each permission's box)
**instagram_business_basic**: Crescent Butterfly Studio is a social media design studio. Each client has a private content calendar. When a client connects their Instagram professional account, we read the account's username, profile picture, follower count and recent media. We show these on the client's dashboard so they can see which account is connected and view their past posts next to the planned ones. We never show this data to anyone except the client and their designer.

**instagram_business_content_publish**: Our designer creates posts in the client's calendar, and the client approves each one. At the approved date and time, our server publishes that post (image, carousel, reel or story) to the client's own Instagram account. Nothing is published unless the client has approved it.

**instagram_business_manage_insights**: After a post goes live, the client's dashboard shows its reach, views, saves and shares, plus account-level reach and profile views. This lets the client and designer see what is working and plan the next posts. The insights are shown only to that client and their designer.

**instagram_business_manage_comments**: The post detail screen on the client's dashboard shows the comments on that post. The client can type a reply there, and we post it to Instagram. If the client turns on a comment keyword (for example "comment GUIDE"), we also read new comments to find that keyword.

**instagram_business_manage_messages**: When the client sets up a comment keyword, anyone who comments that keyword gets one private reply with the link the client chose (Instagram's private-reply-to-comment). We send at most one message per comment, only after a user's comment, and only while the client has the keyword turned on.

## Reviewer test instructions
1. Go to https://my-work.crescentbutterfly23.workers.dev/calendar/ and sign in with the reviewer test login (Natalie: create a test client account and put its email and sign-in steps here; never use a real client).
2. Open **Settings → Your accounts** and click **Connect Instagram**. Sign in with an Instagram Business or Creator test account and allow all the permissions. You'll come back to Settings, which shows "@username on Instagram". *(basic)*
3. Open the calendar, pick the sample post "Reviewer test post", click **Approve**, then **Post now**. The post appears on the Instagram account within about a minute. *(content_publish)*
4. Open the published post in the calendar. Its **Insights** panel shows reach, views, saves and shares, and the dashboard home shows account reach. *(manage_insights)*
5. From another Instagram account, comment "hello" on the post. In the calendar's post detail, the comment shows up. Type a reply and click **Reply**, and the reply appears on Instagram. *(manage_comments)*
6. In the same post, turn on the comment keyword **GUIDE** with any link. From the other account, comment "GUIDE". Within 5 minutes, that account gets one Instagram DM with the link. *(manage_messages)*
7. To clean up, go to **Settings → Disconnect**. This deletes the access key.

## Screencasts Natalie needs to record (one per permission; can be one video with clear sections)
Show the full sign-in flow (step 2) at the start of each video, and use English UI.
1. **basic**: Connect Instagram, the Meta consent screen with the permissions, then back in Settings showing @username, profile picture and follower count.
2. **content_publish**: Approve a post, then Post now, then open the Instagram app or web and show the live post.
3. **manage_insights**: The post's Insights panel and the dashboard home's account numbers.
4. **manage_comments**: A comment showing up in the dashboard, a reply typed there, then that reply visible on Instagram.
5. **manage_messages**: Turning on the keyword, a second account commenting the keyword, then the DM arriving in that account's inbox.

## Only Natalie can do
- Verify the app contact email (it's unverified in Meta right now).
- Create the reviewer test login and fill in step 1 above.
- Record the screencasts.
- Approve this package in chat, then add the permissions and click Submit in App Review (or tell Claude to).
