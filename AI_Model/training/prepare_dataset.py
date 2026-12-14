
import json
from pathlib import Path
from transformers import AutoTokenizer

BASE_DIR = Path(__file__).resolve().parents[2]

MODEL_PATH = BASE_DIR / "AI_Model" / "model" / "Qwen2.5-0.5B-Instruct"
DATASET_PATH = BASE_DIR / "AI_Model" / "dataset" / "voxprep_train_v2.jsonl"
OUTPUT_PATH = BASE_DIR / "AI_Model" / "dataset" / "voxprep_formatted.jsonl"

print("Loading tokenizer...")
tokenizer = AutoTokenizer.from_pretrained(str(MODEL_PATH))

formatted_data = []

with open(DATASET_PATH, "r", encoding="utf-8") as file:
    for line in file:
        if not line.strip():
            continue

        item = json.loads(line)

        question = item["instruction"].strip()

        if item.get("input", "").strip():
            question += "\n\nContext:\n" + item["input"].strip()

        messages = [
    {
        "role": "system",
        "content": (
            "You are VoxPrep, an educational AI assistant. "
            "Answer in the same language and style used by the student. "
            "If the student asks in English, respond in English. "
            "If the student asks in Hinglish, respond in Hinglish. "
            "If the student asks in Hindi, respond in Hindi. "
            "If the language is unclear or unspecified, default to English. "
            "Explain concepts clearly and accurately."
        )
    },
    {"role": "user", "content": question},
    {"role": "assistant", "content": item["output"].strip()}
]

        text = tokenizer.apply_chat_template(
            messages,
            tokenize=False,
            add_generation_prompt=False
        )

        formatted_data.append({"text": text})

with open(OUTPUT_PATH, "w", encoding="utf-8") as file:
    for item in formatted_data:
        file.write(json.dumps(item, ensure_ascii=False) + "\n")

print("Dataset formatting successful!")
print("Total examples:", len(formatted_data))
print("Saved at:", OUTPUT_PATH)
