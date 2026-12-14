
import torch
from pathlib import Path
from transformers import AutoTokenizer, AutoModelForCausalLM
from peft import PeftModel

BASE_DIR = Path(__file__).resolve().parents[2]
BASE_MODEL = BASE_DIR / "AI_Model/model/Qwen2.5-0.5B-Instruct"
LORA_MODEL = BASE_DIR / "AI_Model/model/VoxPrep-LoRA-v2"

tokenizer = AutoTokenizer.from_pretrained(str(BASE_MODEL))

questions = [
    "Explain recursion in simple Hinglish with an example.",
    "What is DBMS? Explain in simple Hinglish.",
    "Explain inheritance in Java with an example."
]

def load_base_model():
    return AutoModelForCausalLM.from_pretrained(
        str(BASE_MODEL),
        dtype=torch.float16,
        device_map="auto"
    )

def generate_response(model, question):
    messages = [
        {
            "role": "system",
            "content": "You are VoxPrep, an educational AI assistant. Answer in the same language as the student. Explain concepts simply with relevant examples."
        },
        {"role": "user", "content": question}
    ]

    prompt = tokenizer.apply_chat_template(
        messages,
        tokenize=False,
        add_generation_prompt=True
    )

    inputs = tokenizer(prompt, return_tensors="pt").to("cuda")

    with torch.no_grad():
        outputs = model.generate(
    **inputs,
    max_new_tokens=250,
    do_sample=False,
    repetition_penalty=1.1,
    pad_token_id=tokenizer.eos_token_id,
    eos_token_id=tokenizer.eos_token_id
)

    return tokenizer.decode(
        outputs[0][inputs["input_ids"].shape[1]:],
        skip_special_tokens=True
    )

print("Loading BASE model...")
base_model = load_base_model()

base_results = []
for question in questions:
    base_results.append(generate_response(base_model, question))

del base_model
torch.cuda.empty_cache()

print("Loading FINE-TUNED VoxPrep model...")
base_model = load_base_model()
fine_model = PeftModel.from_pretrained(base_model, str(LORA_MODEL))

for i, question in enumerate(questions):
    print("\n" + "=" * 60)
    print("QUESTION:", question)
    print("\nBASE MODEL:\n", base_results[i])
    print("\nFINE-TUNED VOXPREP:\n", generate_response(fine_model, question))

print("\nEvaluation completed!")
