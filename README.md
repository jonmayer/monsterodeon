# Monsterodeon

Monsterodeon is a local browser app for watching a CORS-enabled video, following
a live Mastodon hashtag, capturing screenshots, and posting to Mastodon.
One advantage of this client is that it helps the user post appropriately small
screenshots and avoids wasting server storage and bandwidth.

## Run

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.
User instructions are in `ABOUT.html`, which the About button opens.

## GitHub Pages

Pushes to `main` build the app with Vite and publish `dist/` to GitHub Pages at
`https://jonmayer.github.io/monsterodeon/`.

The first publish needs GitHub Pages turned on once: in the repository, open
**Settings → Pages**, and set **Source** to **GitHub Actions**.
After that, each push to `main` deploys the site.

## Tests

```bash
npm test
```

The unit tests cover share-post formatting and parsing, and the rule that an
imported movie never overwrites a saved movie with the same video name.

## Configuration

The Configuration screen has two sections, each with its own Save and Test
connection buttons.
Each field has a `?` icon.
Hover that icon to read what the field does.
Hover a configuration button to read what the button does.

Movie Configuration:

- Saved movie selector, including **New movie...**, plus Delete.
  The first visit saves **Big Buck Bunny** as an example movie and leaves **New
  movie...** selected.
  That example uses `#monsterodeon_testing` for posting and following.
  **Delete All** asks for confirmation, then removes every saved movie, adds Big
  Buck Bunny back, and selects **New movie...**.
- Video name and URL.
  Save and Share both require a video name and a video URL.
- Start time as a date field and one time field, plus a time zone.
  The time field accepts am/pm times such as `9:00pm` and `9pm`, and 24-hour
  times such as `2100` and `21:00`.
  Movies start on a minute boundary.
  One button arms a disarmed movie and disarms an armed movie, and the
  configuration screen stays open.
  Choosing another saved movie keeps the previous movie armed, and selecting it
  again or reloading the page restores that armed schedule.
- Posting hashtags and the followed hashtag.
  Tag names may contain only letters, numbers, and underscores.
  When a tags box is finished, other characters are removed.
- Default visibility, sensitive flag, and content warning
- Test connection checks that the movie URL is playable
- Share opens an editable post.
  The title defaults to `#monsterodeon configuration for` the video name in
  quotes.
  The body starts at `version: 1` and lists the movie settings, including the
  start time and time zone.
  `#` is removed from every body value so those lines do not create extra tags.
  Post publishes the edited title and body to the user's own account.
  **Import** opens a text box for a shared movie configuration.
  The pasted text is sanitized and parsed the same way as a share found by Poll
  Emcees.
  Import can only add a new movie.
  An existing movie is never overwritten.
  Import reads the body from the `version:` line onward, so the title can say
  anything, and puts `#` back on the hashtag fields.
  An imported video URL must be https.
  The hostname is resolved, and the configuration is rejected if that hostname
  is localhost or resolves to any private address.
  An imported start time is stored, and the movie stays unarmed until the user
  selects it and arms the schedule.

User Configuration:

- Mastodon server and access token
- Screenshot size and JPEG quality.
  Screenshot size is big (up to 1080 pixels wide), regular (up to 640 pixels
  wide), or small (up to 566 pixels wide).
  The default is regular.
  A narrower frame stays at its native size.
  The quality label shows an approximate JPEG size for the current screenshot
  size.
  These limits keep each posted screenshot small enough for the conversation and
  spare the Mastodon server extra storage and bandwidth.
- Emcees: Mastodon accounts whose recent posts can be scanned for
  `#monsterodeon` movie shares.
- Test connection checks that the access token can talk to the Mastodon server
- Poll Emcees asks each emcee feed for `#monsterodeon` posts, including boosts,
  and pages past the latest posts so older shares can be found.
  One poll fetches at most 80 posts from any single emcee, and older history for
  that emcee also stops at 80 posts.
  Each entry shows the original author, video URL, start time, hashtags,
  visibility, sensitive flag, and content warning.
  A share is left out if its video hostname is localhost or resolves to any
  private address.
  Select the ones to import, then click Import.
  Import can only add a new movie.
  An existing movie is never overwritten.
  A movie that was already imported is not offered again, even after it is
  deleted.
  Import saves the movie and leaves the current movie selected.
  An imported start time is converted to this browser's time zone, and the movie
  still starts at the same moment the emcee chose once the user arms it.

The live pane follows the configured hashtag.
If that stream disconnects, **Reconnect** loads recent posts and opens the
stream again.

The `?` button beside Access token explains how to create a token on a normal
Mastodon server.
Grant `read` and `write`.
The token already identifies the account.

The video host must send CORS headers.
YouTube, Twitch, and Vimeo embeds cannot be captured.

The built pages send a Content Security Policy that allows scripts only from
this app.
Video, Mastodon, and image hosts stay open because those URLs are chosen by the
user.
The local dev server leaves that policy off so Vite can reload the page.

## Keys

- `c` capture a screenshot and open the text-plus-image compose overlay
- `p` open a text-only compose overlay
- `r` resync to the scheduled movie-sign timeline
- Space play/pause
- Left/Right skip 1 second
- Shift+Left/Right skip 30 seconds
- `,` / `.` skip 30 seconds
- `[` / `]` skip 5 minutes
- Escape abort the open overlay, or exit fullscreen

The player toolbar skips back by 5 minutes, 30 seconds, and 1 second, then shows
one play/pause button, then the matching forward skips.
The rightmost buttons are Capture, Post, and Resync.
Each button shows its hotkey under the icon.
Inactive buttons gray out and keep their size.

## License

Monsterodeon is released under the BSD Zero Clause License (`0BSD`).
See `LICENSE`.
