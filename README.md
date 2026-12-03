# Is This AI?

A Chrome extension that tells you if the song playing on Spotify Web is AI-generated.

It records 20 seconds of the Spotify tab's audio and sends it to a [Modal](https://modal.com) endpoint running [SONICS](https://github.com/awsaf49/sonics) (SpecTTTra, ICLR 2025), a detector trained on Suno and Udio songs.

## How it works

1. Click the extension on `open.spotify.com`, then click **Check this song**.
2. `chrome.tabCapture` records the tab's audio in an offscreen document. You keep hearing the music.
3. The clip is posted to Modal. ffmpeg decodes it to 16 kHz mono, and the model scores every 5-second window.
4. The average score is shown in the popup and on the icon badge: **AI** or **OK**.

## Deploy the backend

Install [uv](https://docs.astral.sh/uv/), then:

```bash
uv sync
uv run modal setup
MODAL_IMAGE_BUILDER_VERSION=2025.06 uv run modal deploy app.py
```

If your workspace already defaults to image builder 2025.06, you can drop that variable.

Make sure the URL that `modal deploy` prints matches `API_URL` in `extension/config.js`.

The endpoint is built to start fast. It uses CPU-only torch wheels, bakes the model weights into the image, takes a memory snapshot after the model loads and runs a warm-up pass, and keeps one container warm (`min_containers=1`). Set `min_containers=0` once the hackathon is over so it stops costing money while idle.

Test it with any audio file:

```bash
curl --data-binary @song.mp3 https://eitanturok--spotify-ai-detector-detector-detect.modal.run
```

## Load the extension

1. Go to `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `extension` folder.
3. Play a song on [open.spotify.com](https://open.spotify.com) and click the extension.

## Tuning

| Setting | Where | Notes |
| --- | --- | --- |
| `SECONDS` | `extension/config.js` | Seconds of audio to record. More audio gives a more stable score. |
| `MODEL` | `app.py` | `awsaf49/sonics-spectttra-alpha-5s` (F1 0.78 per 5s window). `sonics-spectttra-alpha-120s` scores 0.97 F1 on full songs, but needs about 2 minutes of audio, so set `SECONDS = 120` with it. |

## Other detectors worth trying

| Model | Why | Catch |
| --- | --- | --- |
| [SONICS SpecTTTra](https://huggingface.co/awsaf49/sonics-spectttra-alpha-120s) | Used here. Tiny, fast, MIT. | Trained on Suno and Udio only. |
| [MusicDET](https://github.com/Chaolei98/MusicDET) (ICML 2026) | Zero-shot: trained on real music only, so it generalizes to unseen generators. | No trained weights released, so you have to train it yourself. |
| [Fusion Segment Transformer](https://github.com/Mippia/ICASSP2026-FST) (ICASSP 2026) | Reports state-of-the-art results on SONICS and AIME. Weights and a demo are available. | GPL-3.0, and a heavier MERT backbone. |
| [ArtifactNet](https://huggingface.co/intrect/artifactnet) | 4.2M params, claims to generalize across 22 generators. | CC-BY-NC, ONNX only. |
| CLAM / MoM benchmark (arXiv 2512.00621) | 92.5% F1 on the harder MoM benchmark, vs 86.9% for SpecTTTra. | Code and weights not public. |

## Caveats

- No detector is reliable on new generators it hasn't seen. Treat the score as a hint, not a verdict.
- Spotify streams are encrypted (Widevine). Chrome's tab capture records the decoded output, but if Spotify ever blocks capture, the backend sees silence and returns "No audio captured".
