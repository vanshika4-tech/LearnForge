
import re
import torch

from difflib import SequenceMatcher
from transformers import AutoTokenizer, AutoModelForCausalLM
from peft import PeftModel

from AI_Model.model_config import BASE_MODEL, LORA_MODEL


print("Loading VoxPrep model...")

tokenizer = AutoTokenizer.from_pretrained(str(BASE_MODEL))

if tokenizer.pad_token is None:
    tokenizer.pad_token = tokenizer.eos_token

base_model = AutoModelForCausalLM.from_pretrained(
    str(BASE_MODEL),
    dtype=torch.float16,
    device_map="auto"
)

model = PeftModel.from_pretrained(
    base_model,
    str(LORA_MODEL)
)

model.eval()

print("VoxPrep model loaded successfully!")


SYSTEM_PROMPT = (
    "You are VoxPrep, an educational AI assistant. "
    "Answer in the same language and style used by the student. "
    "If the student asks in English, respond in English. "
    "If the student asks in Hinglish, respond in Hinglish. "
    "If the student asks in Hindi, respond in Hindi. "
    "If the language is unclear or unspecified, default to English. "
    "Explain concepts clearly and accurately."
)


def generate_response(messages, max_new_tokens=250):

    prompt = tokenizer.apply_chat_template(
        messages,
        tokenize=False,
        add_generation_prompt=True
    )

    inputs = tokenizer(
        prompt,
        return_tensors="pt",
        add_special_tokens=False,
        truncation=False
    )

    inputs = {
        key: value.to(model.device)
        for key, value in inputs.items()
    }

    input_length = inputs["input_ids"].shape[1]

    print("Input tokens:", input_length)

    with torch.inference_mode():

        outputs = model.generate(
            **inputs,
            max_new_tokens=max_new_tokens,
            do_sample=False,
            repetition_penalty=1.05,
            pad_token_id=tokenizer.pad_token_id,
            eos_token_id=tokenizer.eos_token_id
        )

    response = tokenizer.decode(
        outputs[0][input_length:],
        skip_special_tokens=True
    )

    return response.strip()


def clean_context(text):

    paragraphs = []
    seen = set()

    for paragraph in text.splitlines():

        paragraph = paragraph.strip()

        if not paragraph:
            continue

        normalized = " ".join(
            paragraph.lower().split()
        )

        if normalized not in seen:

            seen.add(normalized)
            paragraphs.append(paragraph)

    return "\n\n".join(paragraphs)


def token_count(text):

    return len(
        tokenizer.encode(
            text,
            add_special_tokens=False
        )
    )


def split_source(text, max_tokens=220):

    sentences = re.split(
        r"(?<=[.!?।])\s+(?=[A-Z])|\n+",
        text
    )

    sections = []
    current = ""

    for sentence in sentences:

        sentence = sentence.strip()

        if not sentence:
            continue

        # Split unusually long sentences by words.
        if token_count(sentence) > max_tokens:

            if current:
                sections.append(current)
                current = ""

            part = ""

            for word in sentence.split():

                candidate = (
                    part + " " + word
                ).strip()

                if token_count(candidate) > max_tokens and part:

                    sections.append(part)
                    part = word

                else:
                    part = candidate

            if part:
                current = part

            continue

        candidate = (
            current + " " + sentence
        ).strip()

        if token_count(candidate) <= max_tokens:

            current = candidate

        else:

            if current:
                sections.append(current)

            current = sentence

    if current:
        sections.append(current)

    return sections


def validate_response(response, source):

    if not response or len(response.split()) < 10:
        return False

    response_lower = response.lower()

    invalid_patterns = [
        "please provide",
        "provide the source",
        "provide the context",
        "provide the material",
        "as an ai",
        "i need more information",
        "i cannot generate",
        "no context provided"
    ]

    if any(
        pattern in response_lower
        for pattern in invalid_patterns
    ):
        return False

    source_words = set(
        re.findall(r"\w+", source.lower())
    )

    response_words = set(
        re.findall(r"\w+", response_lower)
    )

    if not response_words:
        return False

    overlap = len(
        source_words & response_words
    ) / len(response_words)

    if overlap < 0.65:
        return False

    # Reject new numerical values.
    source_numbers = set(
        re.findall(r"\b\d+(?:\.\d+)?\b", source)
    )

    response_numbers = set(
        re.findall(r"\b\d+(?:\.\d+)?\b", response)
    )

    if response_numbers - source_numbers:
        return False

    return True


def explain_section(topic, section, language):

    messages = [
        {
            "role": "system",
            "content": SYSTEM_PROMPT
        },
        {
            "role": "user",
            "content": (
                f"Topic: {topic}\n"
f"Explain only the material relevant to this topic in {language}. "
"Preserve all relevant concept names. "
"Do not solve practice questions unless the topic requests it. "
                "Preserve the original facts and concept names. "
                "Do not add new examples or information."
                "\n\nContext:\n"
                + section
            )
        }
    ]

    # First attempt: trained LoRA model.

    response = generate_response(
        messages,
        max_new_tokens=250
    )

    if validate_response(response, section):

        return response, "lora"

    print("LoRA response rejected. Testing base model...")

    # Second attempt: original Qwen model.

    with model.disable_adapter():

        response = generate_response(
            messages,
            max_new_tokens=250
        )

    if validate_response(response, section):

        return response, "base"

    # Safe fallback: retain original source.

    print("Both responses rejected. Using source text.")

    return section, "source"


def generate_lecture(
    topic,
    source_text,
    language="English"
):

    if not source_text or not source_text.strip():

        raise ValueError(
            "No relevant study material found."
        )

    context = clean_context(source_text)

    if not context:

        raise ValueError(
            "No usable document content found."
        )

    sections = split_source(context)

    print("Preparing source-grounded lecture...")
    print("Source characters:", len(context))
    print("Total source sections:", len(sections))

    explanations = []

    for i, section in enumerate(sections, 1):

        print(
            f"\nProcessing section {i}/{len(sections)}"
        )

        explanation, method = explain_section(
            topic,
            section,
            language
        )

        print("Generation method:", method)

        if method == "source" and language.lower() != "english":
            raise ValueError(
                "Could not generate a validated lecture "
                "in the requested language."
            )

        duplicate = any(
            SequenceMatcher(
                None,
                explanation.lower(),
                previous.lower()
            ).ratio() > 0.95
            for previous in explanations
        )

        if not duplicate:
            explanations.append(explanation)

    if not explanations:

        raise ValueError(
            "Lecture generation failed."
        )

    lecture = "\n\n".join(explanations)

    print("\n========== FINAL GENERATED LECTURE ==========")
    print(lecture)
    print("=============================================")

    return lecture
