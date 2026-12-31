# Monsterodeon

Version 0.1.0.

Monsterodeon is a local browser app for participating in Monsterdon.
The name is a portmanteau of "Monsterdon" and "Odeon."

It facilitates streaming a CORS-enabled video, following  
a live Mastodon hashtag, capturing screenshots, and posting to Mastodon.  Screenshots are resized to conserve mastodon resources.

You can run Monsterodeon locally, or you can use
[`https://jonmayer.github.io/monsterodeon/`](https://jonmayer.github.io/monsterodeon/).

## To Run Locally

Clone this repository.  Install and run:

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173`.
User instructions are in `ABOUT.html`, which the About button opens.

## Tests

```bash
npm test
```

The unit tests cover share-post formatting and parsing, and the rule that an
imported movie never overwrites a saved movie with the same video name.

## License

Monsterodeon is released under the BSD Zero Clause License (`0BSD`).
See `LICENSE`.
