
import torch
from pathlib import Path
from transformers import AutoTokenizer, AutoModelForCausalLM
from peft import PeftModel

BASE_DIR = Path(__file__).resolve().parents[2]

BASE_MODEL = BASE_DIR / "AI_Model/model/Qwen2.5-0.5B-Instruct"
LORA_MODEL = BASE_DIR / "AI_Model/model/VoxPrep-LoRA"

print("Loading tokenizer...")
tokenizer = AutoTokenizer.from_pretrained(str(BASE_MODEL))

print("Loading base model...")
base_model = AutoModelForCausalLM.from_pretrained(
    str(BASE_MODEL),
    dtype=torch.float16,
    device_map="auto"
)

print("Loading VoxPrep LoRA adapter...")
model = PeftModel.from_pretrained(
    base_model,
    str(LORA_MODEL)
)

messages = [
    {
        "role": "system",
        "content": "You are VoxPrep, an educational AI assistant. Explain concepts clearly."
    },
    {
        "role": "user",
        "content": "Explain recursion in simple Hinglish with an example."
    }
]

prompt = tokenizer.apply_chat_template(
    messages,
    tokenize=False,
    add_generation_prompt=True
)

inputs = tokenizer(prompt, return_tensors="pt").to("cuda")

print("\nVoxPrep Response:\n")

with torch.no_grad():
    outputs = model.generate(
        **inputs,
        max_new_tokens=150,
        do_sample=True,
        temperature=0.7,
        top_p=0.9,
        pad_token_id=tokenizer.eos_token_id
    )

response = tokenizer.decode(
    outputs[0][inputs["input_ids"].shape[1]:],
    skip_special_tokens=True
)

print(response)
