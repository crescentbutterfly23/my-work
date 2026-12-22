# Reel numbers from Instagram's API

Checked against Meta's docs on 2026-12-22 (latest version there: v27.0; our code calls v26.0). Sync code: `worker/academy.js`.

## What we can get for a reel
`views`, `reach`, `likes`, `comments`, `saved`, `shares`, `total_interactions`, `ig_reels_avg_watch_time`, `ig_reels_video_view_total_time`, `reels_skip_rate` (share of views that left in the first 3 seconds; new, estimated and "in development").

- Only through a Facebook-type sign-in, not Instagram Login: `reposts`, `viewers`, `total_views`, `total_likes`, `total_comments`, `total_viewers`. We don't use them.
- Not listed for reels: `follows`, `profile_visits`. "Plays" is now `views`.

## What we can't get
**The per-second retention curve.** The metrics list has no such metric; it's only in the Instagram app. That's why Script Lab has the tap-along marker. The video's length isn't in the insights either, so it is typed in or read from the video file.

## Permissions
- Instagram Login: `instagram_business_basic` + `instagram_business_manage_insights`.
- Unified Login: `instagram_basic` + `instagram_manage_insights`. Facebook Login also needs `pages_read_engagement`.
- Professional accounts only. Accounts we don't own or manage need **Advanced Access**, which means App Review ([status](meta-app-review.md)).

## Limits and refresh
- Meta: 4,800 calls × the account's impressions, per rolling 24 hours, for each app and account. Error code 80002 when passed.
- Numbers can be up to 48 hours late and are kept for 2 years. Missing data comes back empty, not as 0, so we show "Not available".
- Cloudflare free plan: 50 outside requests per run. We refresh one account every 15 minutes, about once a day each, 12 reels at a time (13 requests, a few more if the skip rate is refused).

## To check on the first real sync
The page doesn't state the unit for watch time. The code treats it as milliseconds. Compare one reel with the Instagram app before trusting it.

Sources: [media insights](https://developers.facebook.com/documentation/instagram-platform/reference/instagram-media/insights), [insights guide](https://developers.facebook.com/documentation/instagram-platform/insights), [rate limits](https://developers.facebook.com/docs/graph-api/overview/rate-limiting/).
