# Monsterodeon

Monsterodeon is a local browser app for watching a CORS-enabled video, following a live Mastodon hashtag, capturing screenshots, and posting to Mastodon.

## Run

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. User instructions are in `ABOUT.html`, which the About button opens.

## GitHub Pages

Pushes to `main` build the app with Vite and publish `dist/` to GitHub Pages at `https://jonmayer.github.io/monsterodeon/`.

The first publish needs GitHub Pages turned on once: in the repository, open **Settings → Pages**, and set **Source** to **GitHub Actions**. After that, each push to `main` deploys the site.

## Tests

```bash
npm test
```

The unit tests cover share-post formatting and parsing, and the rule that an imported movie never overwrites a saved movie with the same video name.

## Configuration

The Configuration screen has two sections, each with its own Save and Test connection buttons. Each field has a `?` icon. Hover that icon to read what the field does. Hover a configuration button to read what the button does.

Movie Configuration:

- Saved movie selector, including **New movie...**, plus Delete. The first visit saves **Big Buck Bunny** as an example movie and leaves **New movie...** selected. That example uses `#monsterodeon_testing` for posting and following. **Delete All** asks for confirmation, then removes every saved movie, adds Big Buck Bunny back, and selects **New movie...**.
- Video name and URL
- Start time as a date field and one time field, plus a time zone. The time field accepts am/pm times such as `9:00pm` and `9pm`, and 24-hour times such as `2100` and `21:00`. Movies start on a minute boundary. One button arms a disarmed movie and disarms an armed movie, and the configuration screen stays open. Choosing another saved movie keeps the previous movie armed, and selecting it again restores that armed schedule.
- Posting hashtags and the followed hashtag. Tag names may contain only letters, numbers, and underscores. When a tags box is finished, other characters are removed.
- Default visibility, sensitive flag, and content warning
- Test connection checks that the movie URL is playable
- Share opens an editable post. The title defaults to `#monsterodeon configuration for` the video name in quotes. The body starts at `version: 1` and lists the movie settings, including the start time and time zone. `#` is removed from every body value so those lines do not create extra tags. Post publishes the edited title and body to the user's own account. Import reads the body from the `version:` line onward, so the title can say anything, and puts `#` back on the hashtag fields. An imported video URL must be https and must not point at a private host. An imported start time is stored, and the movie stays unarmed until the user selects it and arms the schedule.

User Configuration:

- Mastodon server and access token
- Screenshot size and JPEG quality. Screenshot size is big (up to 1080 pixels wide), regular (up to 640 pixels wide), or small (up to 566 pixels wide). The default is regular. A narrower frame stays at its native size. The quality label shows an approximate JPEG size for the current screenshot size.
- Emcees: Mastodon accounts whose recent posts can be scanned for `#monsterodeon` movie shares.
- Test connection checks that the access token can talk to the Mastodon server
- Poll Emcees scans those recent posts, including boosts, and lists the movie configurations it finds. Each entry shows the original author, video URL, start time, hashtags, visibility, sensitive flag, and content warning. Select the ones to import, then click Import. A saved movie with the same video name is left unchanged. Import saves the movie and leaves the current movie selected. An imported start time is converted to this browser's time zone, and the movie still starts at the same moment the emcee chose once the user arms it.

The live pane follows the configured hashtag. If that stream disconnects, **Reconnect** loads recent posts and opens the stream again.

The `?` button beside Access token explains how to create a token on a normal Mastodon server. Grant `read` and `write`. The token already identifies the account.

The video host must send CORS headers. YouTube, Twitch, and Vimeo embeds cannot be captured.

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

The player toolbar skips back by 5 minutes, 30 seconds, and 1 second, then shows one play/pause button, then the matching forward skips. The rightmost buttons are Capture, Post, and Resync. Each button shows its hotkey under the icon. Inactive buttons gray out and keep their size.

## License

Monsterodeon is released under the BSD Zero Clause License (`0BSD`). See `LICENSE`.
