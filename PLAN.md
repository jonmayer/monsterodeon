---
name: "Monsterodeon"
overview: "Build Monsterodeon, a browser-only Vite app that plays a CORS-enabled video, shows a live hashtag feed beside it, captures a frame from a hotkey or button, and publishes that screenshot to Mastodon with masto.js and default hashtags."
todos:
  - id: "scaffold-app"
    content: "Create the Monsterodeon Vite app shell with player and config views, plus masto and hls.js"
    status: pending
  - id: "player-controls"
    content: "Implement CORS video playback, skip controls, fullscreen hotkeys, countdown-to-movie-sign, prebuffering, resync, and a drift-resistant scheduled start"
    status: pending
  - id: "capture-overlay"
    content: "Capture a JPEG frame from the configured key or button, scale it to the configured height and quality, keep playback running, and show the abort/publish overlay in fullscreen"
    status: pending
  - id: "mastodon-publish"
    content: "Save Mastodon settings locally and publish image or text-only posts with visibility, sensitive/CW, character count, connection test, and duplicate-post protection"
    status: pending
  - id: "live-feed"
    content: "Add a live hashtag pane with readable text, images, scrollback through a larger first page, a configurable followed hashtag, and a draggable pane divider"
    status: pending
  - id: "verify-flow"
    content: "Run the Vite app and verify playback, live feed, schedule, fullscreen capture, abort, and Mastodon publish"
    status: pending
isProject: false
---

# Monsterodeon

## Goal

**Monsterodeon** is a local, browser-only page that plays a configured online
video, shows a live Mastodon hashtag feed beside it, supports playback controls
and a wall-clock scheduled start, captures a screenshot from a hotkey or button,
and publishes that image plus caption to Mastodon.
The name joins Monsterdon with odeon, a hall for watching.
No app backend.

Project folder: [`/home/jonathan/monsterodeon`](/home/jonathan/monsterodeon)

Use the [`masto`](https://www.npmjs.com/package/masto) library (`masto.js`) for
all Mastodon API calls.
It is listed in Mastodon’s official client libraries, runs in the browser, and
supports REST reads, streaming, media upload, and status creation.
A small Vite app will bundle it so the page can import the library without a
custom backend.
The access token needs `read` and `write` scopes.

## Screens

Two views in one Vite app, both using a dark theme so the page can be used in a
darkened room:

- Dark background, low-glare surfaces, and light text with enough contrast to
  stay readable
- Player, live pane, config screen, countdown overlay, and capture overlay all
  use the same dark theme
- Avoid bright white panels, especially in fullscreen
- **Player** (`/`): video pane on the left, draggable divider, live hashtag pane
  on the right, transport controls, schedule control, fullscreen, capture
  button, post button, capture overlay, text-only post overlay
- **Configuration** (`/#/config`): video URL, video name, capture key, resync
  key, screenshot height, JPEG quality, Mastodon server, username, access token,
  posting hashtag list, followed hashtag, default visibility, default sensitive
  flag, and default content warning

If no video URL is saved yet, the player loads a CORS-enabled sample MP4 so the
page can be tried immediately.
Config is saved in `localStorage`.
The access token stays in the browser and is never sent anywhere except the
configured Mastodon server.
The config screen includes a **Test connection** button that calls
`masto.v1.accounts.verifyCredentials()` and confirms the token matches the saved
username.

## Player behavior

The video element loads the configured URL with `crossorigin="anonymous"` so
frames can be copied to a canvas.
Direct MP4/WebM URLs work natively.
HLS `.m3u8` URLs play through `hls.js` when the browser cannot play HLS itself.
The source must send CORS headers; YouTube/Twitch/Vimeo embeds will not work for
capture.
If the canvas is tainted or the frame cannot be exported, show a clear CORS
error instead of a raw `SecurityError`.

Controls:

- Play / pause / resume
- Skip back and forward by 1s, 5s, 1m, and 5m, clamped to the start and end of
  the video
- Current time, duration, and skew
- Capture button, in addition to the hotkey
- Resync button, in addition to the resync hotkey
- Post button, in addition to the `p` hotkey, for a text-only Monsterdon post
- Fullscreen for the whole player shell, so controls and the capture overlay
  remain visible
- Schedule: pick a local wall-clock time and arm it.
  While waiting, the video pane shows a countdown overlay.
  Compare against `Date.now()` on an interval and again when the tab becomes
  visible, so a throttled timer cannot miss the start.
  The tab must stay open.
  If the browser blocks autoplay, show a click-to-start prompt.

Scheduled start sequence:

- As soon as the schedule is armed, load the video with `preload="auto"` and
  keep it paused at the start.
  For HLS, start `hls.js` loading immediately so segments can buffer before
  showtime.
- Treat the movie as ready to start once the browser reports enough data to play
  (`canplay` / `HAVE_FUTURE_DATA`) or some buffered range exists at the start of
  the timeline.
  If that has not happened by the 0-second mark, start anyway and show that
  buffering is still in progress.
- While more than 1 second remains, the video pane shows the countdown labelled
  exactly `countdown to movie sign`, with the remaining time updating every
  second.
- At the 1-second mark, replace that label with exactly `We have movie sign!`
- At 0 seconds, hide the countdown overlay and start the movie.

Resync:

- After a scheduled start at wall-clock time `X`, the intended video timestamp
  at current time `T` is `Y = T - X`
- Seeking, pausing, or other manual control can leave the video away from `Y`
- Resync reads the current time and seeks the video to `Y`, clamped to the start
  and end of the video
- If resync happens before `X`, seek to 0
- If no schedule has been armed, resync is unavailable
- Resync does not change play/pause state except that a successful seek leaves
  the video ready to continue from `Y`
- The controls show skew as `current playback timestamp - desired timestamp Y`.
  Positive skew means the video is ahead of the scheduled timeline.
  Negative skew means it is behind.
  After a successful resync, skew should be about 0.
  If no schedule is armed, show skew as unavailable

Keyboard, ignored while typing in a text field:

- Configured capture key, default `c`: capture a screenshot and open the
  text-plus-image compose overlay
- Resync key, default `r`
- Post key, default `p`, opens a text-only compose overlay
- Space: play / pause
- Left / Right: skip 5s
- Shift+Left / Shift+Right: skip 1m
- Escape: abort the open capture or post overlay, or exit fullscreen if no
  overlay is open

After abort or publish, return focus to the player so hotkeys work again.

## Live Monsterdon pane

Place a scrolling feed immediately to the right of the video pane.
Fullscreen keeps both panes visible.

- Follow one configurable hashtag from the config screen.
  Default: `monsterdon`.
  This is separate from the posting hashtag list.
- On load, fetch a larger first page of recent posts with
  `masto.v1.timelines.tag.list()`, using the instance maximum page size
- Then subscribe with `createStreamingAPIClient()` and
  `streaming.hashtag.subscribe({ tag })` so new posts appear without a refresh
- Discover the streaming URL from the instance endpoint
  `configuration.urls.streaming`
- Render each post with small but readable text: display name, acct, timestamp,
  and status text.
  Sanitize Mastodon HTML before inserting it into the page
- Render attached images in the pane.
  Use the preview URL when available.
  If a post is marked sensitive, hide the image behind a click-to-reveal control
- Prepend new streamed posts, and remove posts when a `delete` event arrives
- Let the user scroll back through the posts already loaded in the pane.
  When the user is already at the top, keep the newest post in view as the
  stream updates.
  When the user has scrolled down to read older posts, leave their scroll
  position alone and show a control to jump back to the latest posts
- Do not fetch additional older pages beyond that first load
- Put a vertical divider between the video pane and the live pane.
  The user can drag it left or right to resize the panes.
  Keep a minimum width on both sides so neither pane collapses.
  Do not persist the divider position
- If Mastodon settings or the followed hashtag are missing, show a short
  empty-state message in the pane instead of failing the video player
- If the stream drops, reconnect once with a short delay, and reload the
  followed tag when config changes

## Capture and publish flow

```mermaid
flowchart TD
  watching[WatchingVideo]
  capture[CaptureFrame]
  overlay[FloatingPreview]
  abort[Abort]
  publish[Publish]
  mastodon[MastodonUploadAndPost]
  watching -->|"press c"| capture
  capture --> overlay
  overlay --> abort
  overlay --> publish
  abort --> watching
  publish --> mastodon
  mastodon --> watching
```

On capture:

1. Freeze the video timestamp and wall-clock capture time immediately, then draw
   the current frame to a canvas and keep playback running
2. If a screenshot height is configured, scale the capture to that height while
   preserving aspect ratio.
   Use that scaled image in the preview and for publication
3. Open a text-plus-image compose overlay showing the captured screenshot and a
   caption box, plus character counter, visibility, sensitive toggle, and
   optional content warning
4. **Abort** or Escape discards the capture and closes the panel
5. **Publish** uploads the image, then posts the status

Publish details, all through `masto`:

- Create a client with `createRestAPIClient({ url, accessToken })` from the
  saved config
- Convert the scaled canvas to a JPEG `Blob` using the configured JPEG quality,
  so large frames stay under typical Mastodon image-size limits
- Upload with `masto.v2.media.create({ file, description })`, where
  `description` is the alt text
- `masto` already polls `GET /api/v1/media/:id` when Mastodon returns `202`, so
  the app waits for that promise instead of writing its own poller
- Post with `masto.v1.statuses.create()` using the caption plus the configured
  default hashtags, the chosen visibility, `sensitive`, and `spoilerText` when a
  content warning is set
- Show a character counter against the instance limit, defaulting to 500,
  including appended hashtags
- Send an `Idempotency-Key` for the publish attempt and disable the button while
  posting, so a retry cannot create a duplicate status
- Alt text includes the video name and the capture time, for example:
  `Big Buck Bunny at 00:12:34, captured 2026-12-30 11:02:15`
- Mastodon’s `/api/*` endpoints allow browser CORS, so `masto` can run entirely
  in the page
- Show success or error in the overlay; on success, close and return to the
  video
- If Mastodon settings are missing, keep Abort available and explain that
  Publish needs configuration

## Text-only post

Pressing `p` or the Post button opens a floating compose panel at any time,
including during playback, countdown, and fullscreen.
The video keeps playing.

- The panel has a text box, character counter, visibility, sensitive toggle,
  optional content warning, Abort, and Publish
- No image is attached
- Publish posts with `masto.v1.statuses.create()` using the entered text plus
  the configured default hashtags
- Abort or Escape closes the panel and returns to the video
- `p` is ignored while typing in a text field or while another overlay is
  already open
- If Mastodon settings are missing, keep Abort available and explain that
  Publish needs configuration

## Files

- [`/home/jonathan/monsterodeon/package.json`](/home/jonathan/monsterodeon/package.json):
  Vite app with `masto` and `hls.js` as dependencies
- [`/home/jonathan/monsterodeon/index.html`](/home/jonathan/monsterodeon/index.html):
  player and config markup
- [`/home/jonathan/monsterodeon/src/styles.css`](/home/jonathan/monsterodeon/src/styles.css):
  dark theme, layout, fullscreen, floating capture panel
- [`/home/jonathan/monsterodeon/src/app.js`](/home/jonathan/monsterodeon/src/app.js):
  routing, config, player, capture, schedule, live feed
- [`/home/jonathan/monsterodeon/src/mastodon.js`](/home/jonathan/monsterodeon/src/mastodon.js):
  thin wrapper around `masto` for credential checks, hashtag timeline reads,
  hashtag streaming, media upload, and status creation
- [`/home/jonathan/monsterodeon/README.md`](/home/jonathan/monsterodeon/README.md):
  how to install, run, create a Mastodon token, and choose a CORS-enabled video
  URL

Install with `npm install`, then run `npm run dev`.
The Vite dev server is enough; there is still no application backend.
Opening the built files directly from disk is unreliable for video CORS and
`fetch`.

## Defaults and limits

- Capture key starts as `c` and can be changed on the config screen
- Resync key starts as `r` and can be changed on the config screen
- Default sample video: a CORS-enabled public MP4
- Default screenshot height: unset, which keeps the native frame height
- Default JPEG quality: 0.85
- Default post visibility: public, changeable in config and again on the capture
  overlay
- Default sensitive flag: off
- Default followed hashtag: `monsterdon`
- Hashtags from config are appended if the caption does not already include them
- Live or DRM streams are out of scope; seeking needs a finite, CORS-enabled
  recording
- Scheduled start only works while the page remains open
- Countdown copy is exact: `countdown to movie sign` until 1 second remains,
  then `We have movie sign!`, then playback at 0
- Live pane loads one larger first page only; older-page pagination is out of
  scope for now
- Pane divider position is not saved
- Cropping before publish is deferred to a later version

## Risks

- Video capture still depends on CORS.
  A URL can play and still refuse frame export.
- HLS, if used, needs CORS on the playlist and every segment.
- Scheduled autoplay can be blocked if the arming click is no longer treated as
  a recent user gesture.
  The click-to-start fallback covers that.
- Prebuffering is best-effort.
  A paused MP4 may not download far ahead, and a slow network can still miss the
  0-second mark.
- Fullscreen, the capture overlay, hotkeys, and the live pane have to share one
  fullscreen shell or the overlay and feed disappear.
- Mastodon status HTML must be sanitized.
  The access token in `localStorage` is acceptable for a local personal app and
  unsafe if this page is hosted publicly.

## Verification

- Confirm the player, config screen, live pane, countdown, and capture overlay
  all use the dark theme
- Load the default sample MP4 and confirm play, pause, resume, skip buttons, and
  playback hotkeys
- Confirm the live pane sits to the right of the video, shows recent posts for
  the followed hashtag, renders images, and updates when a new matching post
  arrives
- Scroll back through the loaded posts in the live pane
- Drag the pane divider left and right and confirm both panes stay usable
- Change the followed hashtag on the config screen and confirm the live pane
  switches to that tag
- Arm a near-future schedule, including after switching away from the tab, and
  confirm the pane shows `countdown to movie sign`, then `We have movie sign!`
  at 1 second, then playback at 0
- Confirm the video begins buffering as soon as the schedule is armed, before
  the countdown reaches 0
- After the scheduled start, confirm the controls show current time, duration,
  and skew
- Seek away from the live timestamp, confirm skew updates, press `r`, and
  confirm the video jumps to elapsed time since movie sign and skew returns near
  0
- Enter fullscreen, capture with both `c` and the button, and confirm the
  overlay appears while the video keeps playing
- Abort with the button and with Escape, then confirm focus returns to the
  player
- Load a non-CORS video URL and confirm the capture error is readable
- Use Test connection on the config screen
- Set a screenshot height and JPEG quality, capture a frame, and confirm the
  preview and published image use that height, aspect ratio, and encoding
  quality
- Press `p` during playback and in fullscreen, publish a text-only post, and
  confirm the text, default hashtags, visibility, and sensitive/CW settings
- Publish a test screenshot post and confirm image, caption, hashtags, alt text,
  visibility, and sensitive/CW settings
- Retry a failed publish and confirm it does not create a duplicate status
- Confirm the same capture overlay works after switching to the config screen
  and back
