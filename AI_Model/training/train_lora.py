
import torch
from pathlib import Path
from datasets import load_dataset
from transformers import AutoModelForCausalLM, AutoTokenizer
from peft import LoraConfig
from trl import SFTTrainer, SFTConfig

# Project paths
BASE_DIR = Path(__file__).resolve().parents[2]

MODEL_PATH = BASE_DIR / "AI_Model" / "model" / "Qwen2.5-0.5B-Instruct"
TRAIN_PATH = BASE_DIR / "AI_Model" / "dataset" / "voxprep_train_split.jsonl"
VAL_PATH = BASE_DIR / "AI_Model" / "dataset" / "voxprep_val.jsonl"
OUTPUT_PATH = BASE_DIR / "AI_Model" / "model" / "VoxPrep-LoRA-v3"

if not torch.cuda.is_available():
    raise RuntimeError("CUDA GPU not detected!")

print("GPU:", torch.cuda.get_device_name(0))

tokenizer = AutoTokenizer.from_pretrained(str(MODEL_PATH))

if tokenizer.pad_token is None:
    tokenizer.pad_token = tokenizer.eos_token

model = AutoModelForCausalLM.from_pretrained(
    str(MODEL_PATH),
    dtype=torch.float16,
    device_map="auto"
)

model.config.use_cache = False
model.gradient_checkpointing_enable()

lora_config = LoraConfig(
    r=8,
    lora_alpha=16,
    target_modules=["q_proj", "k_proj", "v_proj", "o_proj"],
    lora_dropout=0.05,
    bias="none",
    task_type="CAUSAL_LM"
)

print("Loading training dataset...")

train_dataset = load_dataset(
    "json",
    data_files=str(TRAIN_PATH),
    split="train"
)

eval_dataset = load_dataset(
    "json",
    data_files=str(VAL_PATH),
    split="train"
)

print("Training examples:", len(train_dataset))
print("Validation examples:", len(eval_dataset))

training_args = SFTConfig(
    output_dir=str(OUTPUT_PATH),
    num_train_epochs=2,
    per_device_train_batch_size=1,
    per_device_eval_batch_size=1,
    gradient_accumulation_steps=4,
    learning_rate=1e-4,
    fp16=True,
    logging_steps=5,
    eval_strategy="epoch",
    save_strategy="epoch",
    load_best_model_at_end=True,
    metric_for_best_model="eval_loss",
    greater_is_better=False,
    save_total_limit=2,
    gradient_checkpointing=True,
    max_length=512,
    dataset_text_field="text",
    report_to="none",
    optim="adamw_torch"
)

trainer = SFTTrainer(
    model=model,
    args=training_args,
    train_dataset=train_dataset,
    eval_dataset=eval_dataset,
    peft_config=lora_config,
    processing_class=tokenizer
)

print("Starting VoxPrep LoRA v3 training...")

trainer.train()

trainer.save_model(str(OUTPUT_PATH))
tokenizer.save_pretrained(str(OUTPUT_PATH))

print("Training completed!")
print("Adapter saved at:", OUTPUT_PATH)
