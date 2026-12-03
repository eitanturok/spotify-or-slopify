<p align="center"><img src="extension/icon.svg" width="96" alt="Slopify robot logo"></p>

# Slopify

A Chrome extension that puts a little robot under the + button of the song playing on the [Spotify Web Player](https://open.spotify.com). Its color shows how likely the song is to be AI-generated:

<img src="assets/levels.svg" width="488" alt="Gray robot: human, under 33%. Orange robot with a percentage: unsure, 33–66%. Red robot: AI, over 66%. Pulsing gray: checking.">

**It runs 100% on your computer.** The only network requests are to Spotify itself, for its public embed page and 30-second preview. Nothing is sent to any other server. See [PRIVACY.md](PRIVACY.md).

**It judges each song from Spotify's 30-second preview only.** That's the clip Spotify picks to preview the song, usually from the middle rather than the start. AI artifacts that only show up elsewhere in the song are missed.

Not affiliated with Spotify.

## How it works

1. A content script reads the playing song's title and album from Spotify's now-playing bar.
2. It fetches the album's public embed page, `open.spotify.com/embed/album/<id>`, which lists a 30-second preview MP3 for every track, and picks the playing song by title.
3. An offscreen extension page downloads the preview, decodes it to 16 kHz mono, and scores each 5-second window with [SONICS](https://github.com/awsaf49/sonics) (ICLR 2025) using [onnxruntime-web](https://onnxruntime.ai) 1.31.1 in WebAssembly. The result is the average across windows.

There's no tab recording, which wouldn't work anyway: Spotify's web player audio is DRM-protected, so browsers hand extensions silence. [Spot-if-AI](https://github.com/QosmoInc/Spot-if-AI) and [Soulless](https://github.com/Prototypr/ai-music-classifier) use preview clips for the same reason.

## Install from source

Go to `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and pick `extension/`. Then refresh your Spotify tab.

## Rebuild the model

`extension/model.onnx` is SONICS `alpha-5s` with the audio-to-spectrogram step and normalization built in. It takes raw 16 kHz mono audio `[batch, 80000]` and returns `P(AI)` per window. Weights are stored as fp16 (42.6 MB) and cast back to fp32 when loaded, so scores match PyTorch to within 1e-4.

```bash
uv run --with torch==2.7.1 --with torchaudio==2.7.1 --with torchvision==0.22.1 --with onnx \
  --with git+https://github.com/awsaf49/sonics.git python export_onnx.py
```

To try a different ONNX model, change `MODEL` and `WINDOW` at the top of `extension/offscreen.js`.

In the browser, a 30-second preview takes about 0.5–3 seconds to check, depending on the computer. The first check also loads the model, which takes about 2 seconds. Chrome decodes and resamples the MP3 itself. SONICS is sensitive to the resampling filter in the 6–8 kHz band, so scores can differ by up to about 0.15 from those computed with ffmpeg or librosa, mostly on borderline songs.

## Publish to the Chrome Web Store

```bash
cd extension && zip -r ../slopify.zip . -x icon.svg && cd ..
```

Upload `slopify.zip` in the [developer dashboard](https://chrome.google.com/webstore/devconsole). The listing text and permission justifications are in [store/listing.md](store/listing.md), and the promo tile is `store/promo-440x280.png`.

## Accuracy

SONICS was trained on 2024-era Suno and Udio songs. On a Suno song from May 2026, `alpha-5s` scored **0.10** (human). `alpha-120s` scored **0.78** (AI) on the full 4-minute song, but previews are only 30 seconds long. Treat the robot as a hint, not a verdict.

The most promising upgrade is Soulless's ensemble, which adds the [lofcz vocoder fakeprint](https://github.com/lofcz/ai-music-detector). It's a ~15 KB ONNX model that, per Soulless's benchmark, reads 0.00 on human tracks and close to 1.0 on AI tracks.

## Other detectors

| Model | Why | Catch |
| --- | --- | --- |
| [SONICS](https://huggingface.co/awsaf49/sonics-spectttra-alpha-120s) | Used here. Tiny, fast, MIT. | Trained on Suno and Udio only. |
| [Soulless classifier](https://github.com/Prototypr/ai-music-classifier) | SONICS + vocoder fakeprint + metadata, built for 30s previews. MIT. | About 2.9 GB of weights. |
| [MusicDET](https://github.com/Chaolei98/MusicDET) (ICML 2026) | Trained on real music only, so it should generalize to unseen generators. | No trained weights released. |
| [Fusion Segment Transformer](https://github.com/Mippia/ICASSP2026-FST) (ICASSP 2026) | State of the art on SONICS and AIME. Weights available. | GPL-3.0, heavier MERT backbone. |
| [ArtifactNet](https://huggingface.co/intrect/artifactnet) | 4.2M params, claims to work on 22 generators. | CC-BY-NC, ONNX only. |
