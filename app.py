import subprocess

import modal
from fastapi import HTTPException, Request

SAMPLE_RATE = 16000
MODEL = "awsaf49/sonics-spectttra-alpha-5s"

app = modal.App("spotify-ai-detector")


def download_model():
    from sonics import HFAudioClassifier

    HFAudioClassifier.from_pretrained(MODEL)


image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "git")
    .uv_pip_install(
        "torch==2.7.1", "torchaudio==2.7.1", "torchvision==0.22.1", index_url="https://download.pytorch.org/whl/cpu"
    )
    .uv_pip_install("fastapi[standard]==0.115.12", "git+https://github.com/awsaf49/sonics.git")
    .run_function(download_model)
    .env({"HF_HUB_OFFLINE": "1"})
)

with image.imports():
    import numpy as np
    import torch
    from sonics import HFAudioClassifier


def decode(audio_bytes):
    command = ["ffmpeg", "-i", "pipe:0", "-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "f32le", "pipe:1"]
    pcm = subprocess.run(command, input=audio_bytes, capture_output=True, check=True).stdout
    return torch.from_numpy(np.frombuffer(pcm, np.float32).copy())


@app.cls(image=image, cpu=2, enable_memory_snapshot=True, min_containers=1, scaledown_window=300)
class Detector:
    @modal.enter(snap=True)
    def load(self):
        self.model = HFAudioClassifier.from_pretrained(MODEL).eval()
        self.clip_length = self.model.config.audio.max_time * SAMPLE_RATE
        self.ai_probability(torch.zeros(self.clip_length))

    def ai_probability(self, audio):
        if len(audio) < self.clip_length:
            audio = torch.nn.functional.pad(audio, (0, self.clip_length - len(audio)))
        clips = audio.unfold(0, self.clip_length, self.clip_length)
        clips = clips / clips.std(dim=1, keepdim=True).clamp(min=1e-6)
        with torch.inference_mode():
            return torch.sigmoid(self.model(clips)).mean().item()

    @modal.fastapi_endpoint(method="POST")
    async def detect(self, request: Request):
        audio = decode(await request.body())
        if audio.abs().max() < 1e-4:
            raise HTTPException(400, "No audio captured. Is a song playing?")
        return {"ai_probability": self.ai_probability(audio)}
