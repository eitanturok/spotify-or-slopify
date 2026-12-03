# Is This AI?

A Chrome extension that tells you if the song playing on Spotify Web is AI-generated.

Click it on `open.spotify.com`. It records 20 seconds of the tab's audio with `chrome.tabCapture` and posts it to a [Modal](https://modal.com) endpoint running [SONICS](https://github.com/awsaf49/sonics) (ICLR 2025). The endpoint scores each 5-second window and returns the average.

## Run it

```bash
uv sync
uv run modal setup
uv run deploy.py   # deploys, then writes the endpoint URL into extension/offscreen.js
curl --data-binary @song.mp3 https://eitanturok--spotify-ai-detector-detector-detect.us-east.modal.run
```

Then go to `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and pick `extension/`.

Cold starts are fast: CPU-only torch, model weights baked into the image, a memory snapshot taken after a warm-up pass, and one warm container. Set `min_containers=0` in `app.py` when you're done so it stops billing while idle.

## Accuracy

SONICS was trained on 2024-era Suno and Udio songs. On a Suno song from May 2026, the deployed `alpha-5s` model scored **0.10** (human). `alpha-120s` scored **0.78** (AI) on the full 4-minute song. To switch, change `MODEL` in `app.py` and `SECONDS` in `extension/offscreen.js` to 120.

## Other detectors

| Model | Why | Catch |
| --- | --- | --- |
| [SONICS](https://huggingface.co/awsaf49/sonics-spectttra-alpha-120s) | Used here. Tiny, fast, MIT. | Trained on Suno and Udio only. |
| [MusicDET](https://github.com/Chaolei98/MusicDET) (ICML 2026) | Trained on real music only, so it should generalize to unseen generators. | No trained weights released. |
| [Fusion Segment Transformer](https://github.com/Mippia/ICASSP2026-FST) (ICASSP 2026) | State of the art on SONICS and AIME. Weights available. | GPL-3.0, heavier MERT backbone. |
| [ArtifactNet](https://huggingface.co/intrect/artifactnet) | 4.2M params, claims to work on 22 generators. | CC-BY-NC, ONNX only. |
| CLAM (arXiv 2512.00621) | 92.5% F1 on the MoM benchmark vs 86.9% for SONICS. | Code and weights not public. |
