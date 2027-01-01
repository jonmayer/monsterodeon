# Changelog

All notable changes to Monsterodeon are recorded here.
This project uses [Semantic Versioning](https://semver.org/).

## [0.1.2] - 2026-12-31

### Added

- The setup wizard checks the Mastodon instance, identifies its software,
  and shows matching token instructions.
- `#/reset` clears saved settings and starts as a new user.

### Changed

- The first-visit screen offers Setup Wizard or Skip. Skip opens Configuration.
- User Configuration calls the account field Mastodon instance.
- The player stays within the window height. The live pane scrolls on its own
  and keeps the newest 150 posts.

### Fixed

- The live pane no longer grows without bound and pushes the toolbar down.

## [0.1.1] - 2026-12-30

### Added

- Optional first-visit setup for the Mastodon server, access token, and emcees.
  The token is tested before the wizard continues.
- The player status line shows the app version.

## [0.1.0] - 2026-12-30

First numbered release.

### Added

- Browser player for a CORS-enabled MP4, WebM, or HLS video, with a live
  Mastodon hashtag pane beside it.
- Playback controls, hotkeys, fullscreen, and a wall-clock scheduled start.
- Screenshot capture and text-only posting to Mastodon.
- Named screenshot sizes that keep posted images small.
- Saved movie configurations, including a Big Buck Bunny example on first visit.
- Share, copy, paste Import, and Poll Emcees for movie configurations.
- `#monsterodeon` in the share body so Mastodon tags the posted configuration.
- Content Security Policy on the built pages.
- GitHub Pages deploy from `main`.

### Fixed

- HLS playback after `hls.js` attaches to the video element.

### Security

- Shared movie import sanitizes tainted post text, requires a public https
  video URL, and rejects a hostname that resolves to a private address.
- Import can add a new movie and does not overwrite a saved movie with the
  same name.
