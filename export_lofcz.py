# Export the lofcz fakeprint detector from tinygrad to WebAssembly (extension/lofcz_tg.js) and WebGPU (lofcz_webgpu.js).
#   source ~/emsdk/emsdk_env.sh && BEAM=2 PYTHONPATH=/path/to/tinygrad python export_lofcz.py
# Input:  audio [487424] = the 16 kHz clip reflect-padded by 4096 on each side, then zero-filled; frames [1] = len(clip) // 4096 + 1.
# Output: the logit. Same math as extension/lofcz.js.
import base64, json, math, os, re, subprocess, sys
import numpy as np
from tinygrad import Tensor
from tinygrad.nn.state import get_state_dict
from extra.export_model import export_model

N, HOP, LO, HI, FRAMES = 8192, 4096, 512, 4097, 118  # 118 frames covers previews up to 30.2 s
js = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "extension/weights.js")).read()  # the same weights the plain-JS detector uses
weights = np.append(np.frombuffer(base64.b64decode(re.search(r'atob\("(.*?)"\)', js)[1]), np.float32), float(re.search(r"BIAS = (.*);", js)[1]))


def cos_sin(a: int, b: int, n: int):  # exp(-2πi·j·k/n) for j < a, k < b, as two weight matrices
  angle = -2 * np.pi * (np.outer(np.arange(a), np.arange(b)) % n) / n
  return Tensor(np.cos(angle).astype(np.float32)).realize(), Tensor(np.sin(angle).astype(np.float32)).realize()


TABLES = {}  # DFT matrices and twiddles, shipped as weights so tinygrad doesn't recompute cos/sin inside the FFT loops


def fft(re: Tensor, im: Tensor | None):  # complex DFT over the last axis (Cooley-Tukey, radix 16)
  n = re.shape[-1]
  if n <= 32:
    if f"dft{n}" not in TABLES: TABLES[f"dft{n}"] = cos_sin(n, n, n)
    c, s = TABLES[f"dft{n}"]
    return (re @ c, re @ s) if im is None else (re @ c - im @ s, re @ s + im @ c)
  n1, n2 = 16, n // 16
  split = lambda x: x.reshape(*x.shape[:-1], n1, n2).transpose(-1, -2)
  re, im = fft(split(re), None if im is None else split(im))  # DFT over n1
  if f"twiddle{n}" not in TABLES: TABLES[f"twiddle{n}"] = cos_sin(n2, n1, n)
  c, s = TABLES[f"twiddle{n}"]
  re, im = re * c - im * s, re * s + im * c  # twiddle
  re, im = fft(re.transpose(-1, -2), im.transpose(-1, -2))  # DFT over n2
  return re.transpose(-1, -2).flatten(-2), im.transpose(-1, -2).flatten(-2)


class Lofcz:
  def __init__(self):
    self.w = Tensor(weights[:-1].astype(np.float32)).realize()
    self.hann = Tensor((0.5 - 0.5 * np.cos(2 * np.pi * np.arange(N) / N)).astype(np.float32)).realize()
    self.tables = TABLES

  def __call__(self, audio: Tensor, frames: Tensor) -> Tensor:
    halves = audio.reshape(FRAMES + 1, HOP)
    re, im = fft(halves[:-1].cat(halves[1:], dim=1) * self.hann, None)
    power = re[:, LO:HI].square() + im[:, LO:HI].square()
    valid = (Tensor.arange(FRAMES) < frames).float() / frames
    mean = (power.clip(1e-10, 1e6).log2() * (10 / math.log2(10)) * valid[:, None]).sum(0)
    padded = mean.pad(((5, 4),), mode="replicate")
    hull = Tensor.stack(*[padded[i : i + HI - LO] for i in range(10)]).min(0).maximum(-45)
    residue = (mean - hull).clip(0, 5)
    return ((residue / (residue.max() + 1e-6) * self.w).sum() + float(weights[-1])).reshape(1)


if __name__ == "__main__":
  target = sys.argv[1] if len(sys.argv) > 1 else "wasm"
  model, example = Lofcz(), (Tensor.randn(HOP * (FRAMES + 1)).realize(), Tensor([float(FRAMES)]).realize())
  if target == "webgpu":
    js, *_ = export_model(model, "webgpu", *example, model_name="lofcz")
    open("lofcz_webgpu.js", "w").write(js)
  else:
    c, wrapper = export_model(model, "wasm", *example, model_name="lofcz")
    open("/tmp/lofcz.c", "w").write(c)
    subprocess.run(["emcc", "/tmp/lofcz.c", "-O3", "-msimd128", "-o", "extension/lofcz_tg.js", "-sMODULARIZE", "-sEXPORT_NAME=lofczWasm",
                    "-sSINGLE_FILE", "-sENVIRONMENT=web", "-sFILESYSTEM=0", "-sALLOW_MEMORY_GROWTH",
                    '-sEXPORTED_FUNCTIONS=["_net","_malloc","_set_buf"]', "-sEXPORTED_RUNTIME_METHODS=HEAPU8"], check=True)
    state, names = get_state_dict(model), json.loads("[" + re.search(r"const weightNames = \[(.*)\];", wrapper)[1] + "]")
    blob = base64.b64encode(b"".join(state[name].numpy().tobytes() for name in names)).decode()
    sizes = [state[name].numel() for name in names]  # float32 counts, in set_buf order
    open("extension/lofcz_tg.js", "a").write(f"\nconst LOFCZ_TG_WEIGHTS = {{ sizes: {sizes}, data: \"{blob}\" }};\n")
    print("kernels:", len(re.findall(r"^void \w+\(unsigned char", c, re.M)), "weights:", dict(zip(names, sizes)))
