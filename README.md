<p align="center"><img src="extension/icon.svg" width="96" alt="Spotify or Slopify robot logo"></p>

# Spotify or Slopify

A Chrome extension that puts a little robot next to the song playing on Spotify Web. Its color shows how likely the song is to be AI-generated:

<img src="assets/levels.svg" width="468" alt="Green robot: human, under 33%. Yellow: unsure, 33–66%. Red: AI, over 66%. Gray: checking.">

**It judges each song from Spotify's 30-second preview only.** That's the clip Spotify picks to preview the song, usually from the middle rather than the start. AI artifacts that only show up elsewhere in the song are missed.

## How it works

1. A content script reads the playing song's title and album from Spotify's now-playing bar.
2. It fetches the album's public embed page, `open.spotify.com/embed/album/<id>`, which lists a 30-second preview MP3 for every track, and picks the playing song by title.
3. It sends the preview URL to a [Modal](https://modal.com) endpoint. The endpoint downloads the preview and scores each 5-second window with [SONICS](https://github.com/awsaf49/sonics) (ICLR 2025), then returns the average.

There's no tab recording, which wouldn't work anyway: Spotify's web player audio is DRM-protected, so browsers hand extensions silence. [Spot-if-AI](https://github.com/QosmoInc/Spot-if-AI) and [Soulless](https://github.com/Prototypr/ai-music-classifier) use preview clips for the same reason.

## Run it

```bash
uv sync
uv run modal setup
uv run deploy.py   # deploys, then writes the endpoint URL into extension/content.js
```

Then go to `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and pick `extension/`.

Cold starts are fast: CPU-only torch, model weights baked into the image, a memory snapshot taken after a warm-up pass, and one warm container. Set `min_containers=0` in `app.py` when you're done so it stops billing while idle.

## Accuracy

SONICS was trained on 2024-era Suno and Udio songs. On a Suno song from May 2026, the deployed `alpha-5s` model scored **0.10** (human). `alpha-120s` scored **0.78** (AI) on the full 4-minute song, but previews are only 30 seconds long.

The most promising upgrade is Soulless's ensemble, which adds the [lofcz vocoder fakeprint](https://github.com/lofcz/ai-music-detector). It's a ~15 KB ONNX model that, per Soulless's benchmark, reads 0.00 on human tracks and close to 1.0 on AI tracks.

## Other detectors

| Model | Why | Catch |
| --- | --- | --- |
| [SONICS](https://huggingface.co/awsaf49/sonics-spectttra-alpha-120s) | Used here. Tiny, fast, MIT. | Trained on Suno and Udio only. |
| [Soulless classifier](https://github.com/Prototypr/ai-music-classifier) | SONICS + vocoder fakeprint + metadata, built for 30s previews. MIT. | About 2.9 GB of weights. |
| [MusicDET](https://github.com/Chaolei98/MusicDET) (ICML 2026) | Trained on real music only, so it should generalize to unseen generators. | No trained weights released. |
| [Fusion Segment Transformer](https://github.com/Mippia/ICASSP2026-FST) (ICASSP 2026) | State of the art on SONICS and AIME. Weights available. | GPL-3.0, heavier MERT backbone. |
| [ArtifactNet](https://huggingface.co/intrect/artifactnet) | 4.2M params, claims to work on 22 generators. | CC-BY-NC, ONNX only. |
