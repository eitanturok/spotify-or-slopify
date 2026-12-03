# Exports SONICS to extension/model.onnx: raw 16 kHz mono audio [batch, 80000] in, P(AI) [batch] out.
# torchaudio's MelSpectrogram uses complex ops ONNX can't export, so the STFT is rebuilt as two conv1d's.
# Weights are stored as fp16 (half the download) and cast back to fp32 at load, so the math stays fp32.
# Run: uv run --with torch==2.7.1 --with torchaudio==2.7.1 --with torchvision==0.22.1 --with onnx \
#        --with git+https://github.com/awsaf49/sonics.git python export_onnx.py
import math

import numpy as np
import onnx
import torch
import torch.nn.functional as F
from onnx import helper, numpy_helper
from sonics import HFAudioClassifier

MODEL = "awsaf49/sonics-spectttra-alpha-5s"


class Mel(torch.nn.Module):
    def __init__(self, mel):
        super().__init__()
        self.n_fft, self.hop = mel.n_fft, mel.hop_length
        k = torch.arange(self.n_fft // 2 + 1)[:, None]
        n = torch.arange(self.n_fft)[None, :]
        window = torch.hann_window(self.n_fft)
        self.register_buffer("cos", (torch.cos(2 * math.pi * k * n / self.n_fft) * window)[:, None])
        self.register_buffer("sin", (torch.sin(2 * math.pi * k * n / self.n_fft) * window)[:, None])
        self.register_buffer("fb", mel.mel_scale.fb)

    def forward(self, audio):
        x = F.pad(audio[:, None], (self.n_fft // 2, self.n_fft // 2), mode="reflect")
        power = F.conv1d(x, self.cos, stride=self.hop) ** 2 + F.conv1d(x, self.sin, stride=self.hop) ** 2
        return (power.transpose(1, 2) @ self.fb).transpose(1, 2)


class ToDB(torch.nn.Module):
    def forward(self, x):
        db = 10 * torch.log10(x.clamp(min=1e-10))
        return torch.maximum(db, db.amax(dim=(1, 2), keepdim=True) - 80)


def store_weights_as_fp16(path):
    model = onnx.load(path)
    graph, weights, casts = model.graph, [], []
    for weight in graph.initializer:
        array = numpy_helper.to_array(weight)
        if array.dtype == np.float32 and array.size > 1024:
            weights.append(numpy_helper.from_array(array.astype(np.float16), weight.name + "_fp16"))
            casts.append(helper.make_node("Cast", [weight.name + "_fp16"], [weight.name], to=onnx.TensorProto.FLOAT))
        else:
            weights.append(weight)
    nodes = casts + list(graph.node)
    del graph.initializer[:], graph.node[:]
    graph.initializer.extend(weights)
    graph.node.extend(nodes)
    onnx.save(model, path)


class Detector(torch.nn.Module):
    def __init__(self, model):
        super().__init__()
        self.model = model

    def forward(self, audio):
        audio = audio / audio.std(dim=1, keepdim=True).clamp(min=1e-6)
        return torch.sigmoid(self.model(audio))[:, 0]


if __name__ == "__main__":
    model = HFAudioClassifier.from_pretrained(MODEL).eval()
    model.ft_extractor.audio2melspec = Mel(model.ft_extractor.audio2melspec)
    model.ft_extractor.amplitude_to_db = ToDB()
    window = model.config.audio.max_time * 16000
    torch.onnx.export(
        Detector(model), torch.randn(2, window), "extension/model.onnx", dynamo=False, opset_version=17,
        input_names=["audio"], output_names=["probability"], dynamic_axes={"audio": {0: "batch"}, "probability": {0: "batch"}},
    )
    store_weights_as_fp16("extension/model.onnx")
    print(f"wrote extension/model.onnx ({window} samples per window)")
