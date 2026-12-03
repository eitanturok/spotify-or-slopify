import subprocess

import modal
from fastapi import HTTPException, Request

MODEL = "awsaf49/sonics-spectttra-alpha-5s"

app = modal.App("spotify-ai-detector")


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

    @modal.fastapi_endpoint(method="POST")
    async def detect(self, request: Request):
        ffmpeg = ["ffmpeg", "-i", "pipe:0", "-ac", "1", "-ar", "16000", "-f", "f32le", "pipe:1"]
        pcm = subprocess.run(ffmpeg, input=await request.body(), capture_output=True, check=True).stdout
        audio = torch.from_numpy(np.frombuffer(pcm, np.float32).copy())
        if audio.abs().max() < 1e-4:
            raise HTTPException(400, "No audio captured. Is a song playing?")

        audio = torch.nn.functional.pad(audio, (0, max(0, self.window - len(audio))))
        clips = audio.unfold(0, self.window, self.window)
        clips = clips / clips.std(dim=1, keepdim=True).clamp(min=1e-6)
        with torch.inference_mode():
            return {"ai_probability": torch.sigmoid(self.model(clips)).mean().item()}
