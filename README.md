<p align="center"><img src="extension/icon.svg" width="96" alt="Slopify robot logo"></p>

# Slopify

A Chrome extension that puts a little robot under the + button of the song playing on the [Spotify Web Player](https://open.spotify.com). Its color shows how likely the song is to be AI-generated:

<img src="assets/levels.svg" width="488" alt="Gray robot: human, under 5%. Orange robot with a percentage: unsure, 5–50%. Red robot: AI, 50% or more. Pulsing gray: checking.">

**It runs 100% on your computer.** The only network requests are to Spotify itself, for its public embed page and 30-second preview. Nothing is sent to any other server. See [PRIVACY.md](PRIVACY.md).

**It judges each song from Spotify's 30-second preview only.** That's the clip Spotify picks to preview the song, usually from the middle rather than the start. AI artifacts that only show up elsewhere in the song are missed.

Not affiliated with Spotify.

## How it works

1. A content script reads the playing song's title and album from Spotify's now-playing bar.
2. It fetches the album's public embed page, `open.spotify.com/embed/album/<id>`, which lists a 30-second preview MP3 for every track, and picks the playing song by title.
3. It downloads the preview, lets Chrome decode it to 16 kHz mono, and scores it with the [lofcz vocoder fakeprint](https://github.com/lofcz/ai-music-detector): average the 1–8 kHz spectrum, subtract its lower hull, and run the leftover peaks through a logistic regression. AI vocoders leave faint, regularly spaced peaks there that real recordings don't. The detector is written in [tinygrad](https://github.com/tinygrad/tinygrad) and compiled to WebAssembly (`extension/lofcz_tg.js`, 192 KB including its FFT tables and lofcz's 3,585 weights from `ai_music_detector.onnx`, kept in `weights.npy`).

There's no tab recording, which wouldn't work anyway: Spotify's web player audio is DRM-protected, so browsers hand extensions silence. [Spot-if-AI](https://github.com/QosmoInc/Spot-if-AI) and [Soulless](https://github.com/Prototypr/ai-music-classifier) use preview clips for the same reason.

## Where the detector comes from

- **Method:** D. Afchar, G. Meseguer-Brocal, K. Akesbi and R. Hennequin (Deezer Research), [A Fourier Explanation of AI-music Artifacts](https://arxiv.org/abs/2506.19108), ISMIR 2025. They prove that the upsampling (transposed convolution) layers in AI music generators leave small, regularly spaced peaks in the spectrum, set by the architecture rather than the training data, and detect AI music from these "fakeprints".
- **Model and weights:** [lofcz/ai-music-detector](https://github.com/lofcz/ai-music-detector) (MIT), an open-source implementation of that method. We use its `ai_music_detector.onnx`, a logistic regression on the fakeprint trained on real music from FMA and AI songs from SONICS (Suno and Udio). Its 3,585 weights and bias are copied into `weights.npy`.
- **Deezer's own code** for the paper, [deezer/ismir25-ai-music-detector](https://github.com/deezer/ismir25-ai-music-detector), is CC BY-NC 4.0 and is not used here. Deezer says the work led to patent applications in December 2024, so check before any commercial use.
- **Runtime:** [tinygrad](https://github.com/tinygrad/tinygrad), compiled to WebAssembly with Emscripten.

## Install from source

Go to `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and pick `extension/`. Then refresh your Spotify tab.

## Speed and accuracy check

Checking a song takes about 0.2–0.4 seconds from the moment it starts playing, mostly downloading the preview. The detector itself takes about 50 ms.

Chrome decodes and resamples the MP3 itself. On 200 eval clips (100 human hits, 80 songs by AI artists on Spotify, 20 Suno songs), the in-browser scores match the Python reference (ffmpeg + `torchaudio.transforms.Resample`) with correlation 0.9999 and a maximum difference of 0.049. No song changed color.

## Rebuild the tinygrad WebAssembly

`export_lofcz.py` writes the detector in tinygrad (FFT as radix-16 Cooley-Tukey matmuls), searches kernels with `BEAM=2`, exports with `extra/export_model.py` (`target="wasm"`), and compiles the C with Emscripten. Built with tinygrad master `44b82321960c18aa4ed43634e2b9f852fe72b463`, plus a small fix in `export_model.py` (`tinygrad_export_fix.patch`): it stores generated kernels in a dict keyed by kernel name, and two different kernels in this model get the same name, so the second silently replaced the first and the exported WebAssembly computed the wrong answer. The patch gives the second kernel a unique name.

```bash
git -C /path/to/tinygrad apply $PWD/tinygrad_export_fix.patch
source ~/emsdk/emsdk_env.sh
BEAM=2 DEV=CPU PYTHONPATH=/path/to/tinygrad python export_lofcz.py
```

The model has a fixed input size: 118 frames, which covers previews up to 30.2 seconds. Shorter previews are zero-padded, and a frame count input averages only the real frames. On the 200 eval clips it matches the Python reference to within 0.049, and no song changes color. In Chrome it takes about 49 ms per preview (setup 14 ms).

## Publish to the Chrome Web Store

```bash
cd extension && zip -r ../slopify.zip . -x icon.svg && cd ..
```

Upload `slopify.zip` in the [developer dashboard](https://chrome.google.com/webstore/devconsole). The listing text and permission justifications are in [store/listing.md](store/listing.md), and the promo tile is `store/promo-440x280.png`.

## Accuracy

On the same 200 clips:

| Set | Gray (human) | Orange (unsure) | Red (AI) |
| --- | --- | --- | --- |
| 100 human hits | 100 | 0 | 0 |
| 80 songs by AI artists on Spotify | 13 | 2 | 65 |
| 20 Suno songs | 0 | 1 | 19 |

It never flagged a human song, and it caught 84 of 100 AI songs. AI songs that were mastered or re-encoded heavily can lose the fakeprint and read as human. Treat the robot as a hint, not a verdict.

## Other detectors

| Model | Why | Catch |
| --- | --- | --- |
| [lofcz fakeprint](https://github.com/lofcz/ai-music-detector) | Used here. 3,585 weights, run with tinygrad. | Misses AI songs whose vocoder peaks were mastered away. |
| [SONICS](https://huggingface.co/awsaf49/sonics-spectttra-alpha-120s) | Used in v1.1. Small, MIT. | Trained on 2024 Suno and Udio. Scored many 2026 AI songs as human. |
| [Soulless classifier](https://github.com/Prototypr/ai-music-classifier) | SONICS + vocoder fakeprint + metadata, built for 30s previews. MIT. | About 2.9 GB of weights. |
| [MusicDET](https://github.com/Chaolei98/MusicDET) (ICML 2026) | Trained on real music only, so it should generalize to unseen generators. | No trained weights released. |
| [Fusion Segment Transformer](https://github.com/Mippia/ICASSP2026-FST) (ICASSP 2026) | State of the art on SONICS and AIME. Weights available. | GPL-3.0, heavier MERT backbone. |
| [ArtifactNet](https://huggingface.co/intrect/artifactnet) | 4.2M params, claims to work on 22 generators. | CC-BY-NC, ONNX only. |
