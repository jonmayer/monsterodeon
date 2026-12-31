# TODO

Possible future features.

- Render Mastodon custom emoji in live-pane account names.
  Display names can include `:shortcode:` text, and the account `emojis` list
  has the matching images.
  Names are shown as plain text today.
- Crop a screenshot before publishing it.
  The original plan deferred cropping to a later version.
- Create a custom domain for this web app.
  GitHub Pages publishes this project at
  `https://jonmayer.github.io/monsterodeon/`, which shares the origin
  `https://jonmayer.github.io` with every other project site on that account.
  The path is not part of the origin, so those pages share `localStorage`,
  including the Mastodon access token.
  A custom domain on this repository, such as `monsterodeon.example.com`, gives
  the app its own origin so sibling Pages apps cannot read that storage.
  Set the domain on this repository, not only on the user site, because a
  user-site domain still publishes project sites as paths under the same host.
