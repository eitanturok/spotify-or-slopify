import subprocess

import modal
from fastapi import HTTPException, Response

MODEL = "awsaf49/sonics-spectttra-alpha-5s"

app = modal.App("spotify-or-slopify")


def download_model():
    from sonics import HFAudioClassifier

    HFAudioClassifier.from_pretrained(MODEL)


image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "git")
    .uv_pip_install("torch==2.7.1", "torchaudio==2.7.1", "torchvision==0.22.1", index_url="https://download.pytorch.org/whl/cpu")
    .uv_pip_install("fastapi[standard]==0.115.12", "git+https://github.com/awsaf49/sonics.git")
    .run_function(download_model)
    .env({"HF_HUB_OFFLINE": "1"})
)

with image.imports():
    import numpy as np
    import torch
    from sonics import HFAudioClassifier


@app.cls(image=image, cpu=2, enable_memory_snapshot=True, min_containers=1)
class Detector:
    @modal.enter(snap=True)
    def load(self):
        self.model = HFAudioClassifier.from_pretrained(MODEL).eval()
        self.window = self.model.config.audio.max_time * 16000
        self.model(torch.zeros(1, self.window))

    @modal.fastapi_endpoint()
    def detect(self, preview: str, response: Response):
        response.headers["Access-Control-Allow-Origin"] = "https://open.spotify.com"
        if not preview.startswith("https://p.scdn.co/"):
            raise HTTPException(400, "Not a Spotify preview URL")

        ffmpeg = ["ffmpeg", "-i", preview, "-ac", "1", "-ar", "16000", "-f", "f32le", "pipe:1"]
        pcm = subprocess.run(ffmpeg, capture_output=True, check=True).stdout
        audio = torch.from_numpy(np.frombuffer(pcm, np.float32).copy())
        audio = torch.nn.functional.pad(audio, (0, max(0, self.window - len(audio))))
        clips = audio.unfold(0, self.window, self.window)
        clips = clips / clips.std(dim=1, keepdim=True).clamp(min=1e-6)
        with torch.inference_mode():
            return {"ai_probability": torch.sigmoid(self.model(clips)).mean().item()}
