from pathlib import Path
import os

BASE_DIR = Path(__file__).resolve().parent

BASE_MODEL = BASE_DIR / "model" / "Qwen2.5-0.5B-Instruct"

LORA_MODEL = BASE_DIR / "model" / os.getenv(
    "VOXPREP_MODEL_VERSION",
    "VoxPrep-LoRA-v3"
)