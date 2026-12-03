import os
import re
from pathlib import Path

os.environ.setdefault("MODAL_IMAGE_BUILDER_VERSION", "2025.06")
import modal

from app import app

with modal.enable_output():
    app.deploy()

url = modal.Cls.from_name(app.name, "Detector")().detect.get_web_url()
js = Path(__file__).parent / "extension" / "offscreen.js"
js.write_text(re.sub(r'API_URL = ".*"', f'API_URL = "{url}"', js.read_text()))
print(f"\n{url}\nsaved to extension/offscreen.js")
