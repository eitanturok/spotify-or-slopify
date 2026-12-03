# Chrome Web Store listing

## Name

Slopify – AI music detector

## Short description (132 characters max)

Shows whether the song playing on the Spotify Web Player sounds AI-generated. Runs on your computer. Not affiliated with Spotify.

## Detailed description

Slopify adds a small robot under the + button of the song playing on the Spotify Web Player (open.spotify.com). Its color shows how likely the song is to be AI-generated:

• Gray: sounds human-made (under 33%)
• Orange, with a percentage: hard to tell (33–66%)
• Red: likely AI-generated (over 66%)

Click the extension icon to see the song, the result, and what Slopify is doing right now.

How it works: Slopify listens to Spotify's own 30-second preview of each song and checks it with SONICS, an open-source AI-music detector (ICLR 2025). Everything runs on your computer. Nothing is sent to any server, and no account is needed.

Good to know:
• It only hears the 30-second preview, not the whole song.
• Detectors can be wrong, especially for new AI generators. Treat the robot as a hint, not a verdict.
• Some songs have no preview, so they can't be checked.

Open source: https://github.com/eitanturok/spotify-or-slopify

Slopify is not affiliated with, endorsed by, or sponsored by Spotify.

## Category

Tools (or Entertainment)

## Single purpose

Shows whether the song currently playing on the Spotify Web Player is likely AI-generated.

## Permission justifications

- **storage:** Saves the most recent result locally so the popup can show it. Nothing leaves the browser.
- **offscreen:** Runs the bundled AI-music detection model (WebAssembly) in an offscreen page, because extension service workers can't decode audio.
- **Content script on https://open.spotify.com/*:** Reads the playing song's title and album from the page, fetches Spotify's public embed page and 30-second preview for that song, and shows the result next to the song.
- **Remote code:** None. All code and the model are bundled in the package. `wasm-unsafe-eval` is only needed to run the bundled onnxruntime WebAssembly.

## Privacy tab

- Data collected: none.
- Privacy policy URL: https://github.com/eitanturok/spotify-or-slopify/blob/main/PRIVACY.md

## Assets

- Icon: `extension/icons/128.png`
- Small promo tile (440×280): `store/promo-440x280.png`
- Screenshots (1280×800, at least one): take these yourself on open.spotify.com with a song playing and the popup open.
