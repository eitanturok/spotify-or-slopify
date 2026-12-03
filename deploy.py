import os
import re
from pathlib import Path

os.environ.setdefault("MODAL_IMAGE_BUILDER_VERSION", "2025.06")

import modal

from app import app

with modal.enable_output():
    app.deploy()

url = modal.Cls.from_name(app.name, "Detector")().detect.get_web_url()
config = Path(__file__).parent / "extension" / "config.js"
config.write_text(re.sub(r'API_URL = ".*"', f'API_URL = "{url}"', config.read_text()))

print(f"\nAPI_URL = {url}")
print(f"Saved to {config.relative_to(Path.cwd())}. Reload the extension in chrome://extensions.")
