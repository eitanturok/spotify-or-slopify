# Compile the lofcz fakeprint detector (github.com/lofcz/ai-music-detector) from tinygrad to WebAssembly: extension/lofcz_tg.js
#   source ~/emsdk/emsdk_env.sh && BEAM=2 DEV=CPU PYTHONPATH=/path/to/tinygrad python export_lofcz.py
# Input:  audio [487424] = a 16 kHz clip, reflect-padded by 4096 on each side, then zero-filled. frames [1] = len(clip) // 4096 + 1
# Output: the logit
import base64, json, math, re, subprocess
import numpy as np
from tinygrad import Tensor
from tinygrad.nn.state import get_state_dict
from extra.export_model import export_model

N, HOP, LO, HI, FRAMES = 8192, 4096, 512, 4097, 118  # 16 kHz audio, so bins 512..4096 are 1-8 kHz. 118 frames covers 30.2 s
weights = np.load("weights.npy")  # lofcz's 3585 logistic regression weights, then the bias, from its ai_music_detector.onnx


class Lofcz:
  def __init__(self):
    self.w = Tensor(weights[:-1]).realize()
    self.hann = Tensor((0.5 - 0.5 * np.cos(2 * np.pi * np.arange(N) / N)).astype(np.float32)).realize()
    self.tables = {}  # DFT matrices and twiddles, shipped as weights

  def table(self, a: int, b: int, n: int):  # exp(-2πi·j·k/n) for j < a, k < b
    name = f"{a}x{b}x{n}"
    if name not in self.tables:
      angle = -2 * np.pi * (np.outer(np.arange(a), np.arange(b)) % n) / n
      self.tables[name] = [Tensor(np.cos(angle).astype(np.float32)).realize(), Tensor(np.sin(angle).astype(np.float32)).realize()]
    return self.tables[name]

  def fft(self, re: Tensor, im: Tensor | None):  # complex DFT over the last axis: radix-16 Cooley-Tukey, as matmuls
    n = re.shape[-1]
    if n <= 32:
      c, s = self.table(n, n, n)
      return (re @ c, re @ s) if im is None else (re @ c - im @ s, re @ s + im @ c)
    split = lambda x: x.reshape(*x.shape[:-1], 16, n // 16).transpose(-1, -2)
    re, im = self.fft(split(re), None if im is None else split(im))
    c, s = self.table(n // 16, 16, n)
    re, im = re * c - im * s, re * s + im * c
    re, im = self.fft(re.transpose(-1, -2), im.transpose(-1, -2))
    return re.transpose(-1, -2).flatten(-2), im.transpose(-1, -2).flatten(-2)

  def __call__(self, audio: Tensor, frames: Tensor) -> Tensor:
    halves = audio.reshape(FRAMES + 1, HOP)
    re, im = self.fft(halves[:-1].cat(halves[1:], dim=1) * self.hann, None)
    power = re[:, LO:HI].square() + im[:, LO:HI].square()
    valid = (Tensor.arange(FRAMES) < frames).float() / frames  # average only the real frames of short previews
    mean = (power.clip(1e-10, 1e6).log2() * (10 / math.log2(10)) * valid[:, None]).sum(0)
    padded = mean.pad(((5, 4),), mode="replicate")
    hull = Tensor.stack(*[padded[i : i + HI - LO] for i in range(10)]).min(0).maximum(-45)
    residue = (mean - hull).clip(0, 5)
    return ((residue / (residue.max() + 1e-6) * self.w).sum() + float(weights[-1])).reshape(1)


if __name__ == "__main__":
  model = Lofcz()
  c, wrapper = export_model(model, "wasm", Tensor.randn(HOP * (FRAMES + 1)).realize(), Tensor([float(FRAMES)]).realize(), model_name="lofcz")
  open("/tmp/lofcz.c", "w").write(c)
  subprocess.run(["emcc", "/tmp/lofcz.c", "-O3", "-msimd128", "-o", "extension/lofcz_tg.js", "-sMODULARIZE", "-sEXPORT_NAME=lofczWasm",
                  "-sSINGLE_FILE", "-sENVIRONMENT=web", "-sFILESYSTEM=0", "-sALLOW_MEMORY_GROWTH",
                  '-sEXPORTED_FUNCTIONS=["_net","_malloc","_set_buf"]', "-sEXPORTED_RUNTIME_METHODS=HEAPF32"], check=True)
  state, names = get_state_dict(model), json.loads("[" + re.search(r"const weightNames = \[(.*)\];", wrapper)[1] + "]")
  data = base64.b64encode(b"".join(state[name].numpy().tobytes() for name in names)).decode()
  sizes = [state[name].numel() for name in names]  # float32 counts, in set_buf order
  open("extension/lofcz_tg.js", "a").write(f'\nconst LOFCZ_TG_WEIGHTS = {{ sizes: {sizes}, data: "{data}" }}\n')
