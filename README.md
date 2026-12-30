# Monsterodeon

Monsterodeon is a local browser app for watching a CORS-enabled video, following a live Mastodon hashtag, capturing screenshots, and posting to Mastodon.

## Run

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.

## Configuration

The Configuration screen has two sections, each with its own Save and Test connection buttons.

Movie Configuration:

- Saved movie selector, including **New movie...**, plus Delete
- Video name and URL
- Start time, then arm or disarm the scheduled start
- Posting hashtags and the followed hashtag
- Default visibility, sensitive flag, and content warning
- Test connection checks that the movie URL is playable
- Share opens a pre-formatted `#monsterodeon` post with `version: 1` and the movie settings. Post publishes that text to the user's own account.

User Configuration:

- Mastodon server, username, and access token
- Screenshot height and JPEG quality
- Emcees: Mastodon accounts to poll for `#monsterodeon` movie shares. The `?` icon beside Emcees describes this on mouse-over.
- Test connection checks that the access token can talk to the Mastodon server

While the page is open, Monsterodeon occasionally checks the emcee accounts. A new share is imported as a movie configuration only when no saved movie already has that video name.

The `?` button beside Access token explains how to create a token on a normal Mastodon server. Grant `read` and `write`. The token already identifies the account; username is only used to confirm that the token belongs to the expected user.

The video host must send CORS headers. YouTube, Twitch, and Vimeo embeds cannot be captured.

## Keys

- `c` capture a screenshot and open the text-plus-image compose overlay
- `p` open a text-only compose overlay
- `r` resync to the scheduled movie-sign timeline
- Space play/pause
- Left/Right skip 5 seconds
- Shift+Left/Right skip 1 minute
- `,` / `.` skip 1 second
- `[` / `]` skip 5 minutes
- Escape abort the open overlay, or exit fullscreen

The player toolbar uses `<<<`, `<<`, `<`, and `‹` to skip back, then play and pause, then the matching forward icons. Each button shows its hotkey under the icon. Inactive buttons gray out and keep their size.
