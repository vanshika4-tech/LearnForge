
import json
import torch
import gc
from pathlib import Path
from transformers import AutoTokenizer, AutoModelForCausalLM
from peft import PeftModel

# --------------------------------
# 1. Project Paths
# --------------------------------

BASE_DIR = Path(__file__).resolve().parents[2]

MODEL_PATH = BASE_DIR / "AI_Model" / "model" / "Qwen2.5-0.5B-Instruct"
ADAPTER_PATH = BASE_DIR / "AI_Model" / "model" / "VoxPrep-LoRA-v3"

TEST_PATH = BASE_DIR / "AI_Model" / "dataset" / "voxprep_test.jsonl"

# New output file: previous results remain safe
OUTPUT_PATH = (
    BASE_DIR / "AI_Model" / "dataset" / "voxprep_same_prompt_comparison.jsonl"
)

# --------------------------------
# 2. Same Improved Prompt for Both Models
# --------------------------------

BASE_SYSTEM_PROMPT = """
You are VoxPrep, a reliable educational AI assistant.

LANGUAGE:
- Reply in the same language and style as the student.
- English questions: answer in English.
- Hinglish questions: answer in simple Hinglish.
- Hindi questions: answer in Hindi.
- If unclear, use English.

ACCURACY:
- Give factually correct and technically accurate answers.
- Never invent facts, definitions, outputs, or examples.
- If you are unsure, clearly say so instead of guessing.
- Read the complete question before answering.
- Do not confuse similar concepts.

EXPLANATION:
- Start with a direct answer.
- Explain the concept in simple, student-friendly steps.
- Use a small relevant example when helpful.
- Explain important technical terms.

PROGRAMMING:
- Follow the programming language requested in the question.
- If no language is specified, use Java for programming questions.
- Provide complete, syntactically correct code when code is requested.
- Check variable types, return types, syntax, and edge cases.
- Never provide code that contradicts the explanation.
- Show the expected output for example-based code questions.
- Explain the code step by step when the student asks for explanation.

PROBLEM SOLVING:
- Show the important steps and calculations.
- Verify the final answer before presenting it.
- For dry runs, trace the actual variable values in order.

STYLE:
- Use headings or bullet points when useful.
- Keep answers focused on the question.
- Avoid unnecessary repetition and overly complicated language.
"""


# --------------------------------
# 3. Load Test Dataset
# --------------------------------

def load_test_data():
    with open(TEST_PATH, "r", encoding="utf-8") as file:
        return [
            json.loads(line)
            for line in file
            if line.strip()
        ]


# --------------------------------
# 4. Generate Answers
# --------------------------------

def generate_answers(
    model,
    tokenizer,
    questions,
    model_name,
    system_prompt
):
    results = []
    model.eval()

    for index, item in enumerate(questions, start=1):

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": item["instruction"]}
        ]

        inputs = tokenizer.apply_chat_template(
            messages,
            tokenize=True,
            add_generation_prompt=True,
            return_dict=True,
            return_tensors="pt"
        )

        inputs = {
            key: value.to(model.device)
            for key, value in inputs.items()
        }

        with torch.no_grad():
            outputs = model.generate(
                **inputs,
                max_new_tokens=350,
                do_sample=False,
                repetition_penalty=1.1,
                pad_token_id=tokenizer.pad_token_id,
                eos_token_id=tokenizer.eos_token_id
            )

        input_length = inputs["input_ids"].shape[-1]

        answer = tokenizer.decode(
            outputs[0][input_length:],
            skip_special_tokens=True
        ).strip()

        results.append({
            "instruction": item["instruction"],
            "expected_output": item["output"],
            "generated_output": answer
        })

        print(
            f"{model_name}: Question {index}/{len(questions)} completed"
        )

        del inputs, outputs

    return results


# --------------------------------
# 5. Main Evaluation
# --------------------------------

def main():

    print("Loading test dataset...")

    questions = load_test_data()

    print("Total test questions:", len(questions))

    print("\nLoading tokenizer...")

    tokenizer = AutoTokenizer.from_pretrained(
        str(MODEL_PATH)
    )

    # --------------------------------
    # A. Evaluate Base Qwen
    # --------------------------------

    print("\nLoading Base Qwen model...")

    base_model = AutoModelForCausalLM.from_pretrained(
        str(MODEL_PATH),
        torch_dtype=torch.float16,
        device_map="auto"
    )

    print("\nTesting Base Qwen with improved prompt...")

    base_results = generate_answers(
        base_model,
        tokenizer,
        questions,
        "Base Qwen",
        BASE_SYSTEM_PROMPT
    )

    del base_model
    gc.collect()
    torch.cuda.empty_cache()

    # --------------------------------
    # B. Evaluate Fine-tuned VoxPrep V3
    # --------------------------------

    print("\nLoading Fine-tuned VoxPrep V3 model...")

    base_model = AutoModelForCausalLM.from_pretrained(
        str(MODEL_PATH),
        torch_dtype=torch.float16,
        device_map="auto"
    )

    finetuned_model = PeftModel.from_pretrained(
        base_model,
        str(ADAPTER_PATH)
    )

    print("\nTesting VoxPrep V3 with the same improved prompt...")

    finetuned_results = generate_answers(
        finetuned_model,
        tokenizer,
        questions,
        "VoxPrep V3",
        BASE_SYSTEM_PROMPT
    )

    # --------------------------------
    # C. Save Comparison Results
    # --------------------------------

    print("\nSaving evaluation results...")

    with open(OUTPUT_PATH, "w", encoding="utf-8") as file:

        for index in range(len(questions)):

            result = {
                "instruction": questions[index]["instruction"],
                "expected_output": questions[index]["output"],
                "base_output": base_results[index]["generated_output"],
                "finetuned_output": finetuned_results[index]["generated_output"]
            }

            file.write(
                json.dumps(result, ensure_ascii=False) + "\n"
            )

    print("\nEvaluation completed successfully!")
    print("Total questions evaluated:", len(questions))
    print("Results saved at:", OUTPUT_PATH)

    del finetuned_model, base_model
    gc.collect()
    torch.cuda.empty_cache()


if __name__ == "__main__":
    main()
