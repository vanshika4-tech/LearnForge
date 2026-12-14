
import os
import re

os.environ["HF_HOME"] = os.path.join(
    os.path.dirname(__file__), "cache", "huggingface"
)

import numpy as np
import faiss
from sentence_transformers import SentenceTransformer

print("Loading embedding model...")
model = SentenceTransformer(
    "sentence-transformers/all-MiniLM-L6-v2",
    device="cpu",
    local_files_only=True
)

def normalize_text(text):
    return re.sub(r"\s+", " ", text).strip()


def is_question_query(topic):
    return bool(re.search(
        r"\b(pyqs?|mcqs?|questions?|quiz|practice|"
        r"exercises?|solve|answers?|question bank)\b",
        topic.lower()
    ))


def question_density_penalty(text):

    question_marks = text.count("?")

    question_numbers = len(
        re.findall(r"\bq\s*\d+\s*[.:]?", text.lower())
    )

    option_patterns = len(
        re.findall(
            r"(?:^|\s)[a-e][.)]\s+\S",
            text.lower()
        )
    )

    penalty = 0.0

    if question_marks >= 3:
        penalty += 0.04

    if question_numbers >= 2:
        penalty += 0.08

    if option_patterns >= 6:
        penalty += 0.08

    return min(penalty, 0.15)


def is_duplicate(text, selected_texts):

    current = normalize_text(text).lower()
    current_words = set(current.split())

    for previous in selected_texts:

        previous = normalize_text(previous).lower()

        if current == previous:
            return True

        previous_words = set(previous.split())
        union = current_words | previous_words

        if not union:
            continue

        similarity = len(
            current_words & previous_words
        ) / len(union)

        if similarity >= 0.90:
            return True

    return False


def remove_overlap(previous, current):

    previous = normalize_text(previous)
    current = normalize_text(current)

    previous_words = previous.split()
    current_words = current.split()

    max_overlap = min(
        len(previous_words),
        len(current_words),
        100
    )

    for size in range(max_overlap, 3, -1):

        left = " ".join(
            previous_words[-size:]
        ).lower()

        right = " ".join(
            current_words[:size]
        ).lower()

        if left == right:
            return " ".join(current_words[size:])

    return current


def retrieve_chunks(
    topic,
    chunks,
    top_k=8,
    threshold=-1.0
):

    if not topic or not topic.strip() or top_k <= 0:
        return []

    chunks = [
        c.strip()
        for c in chunks
        if isinstance(c, str) and c.strip()
    ]

    if not chunks:
        return []

    # STEP 1: Generate normalized embeddings.

    embeddings = model.encode(
        chunks,
        convert_to_numpy=True,
        normalize_embeddings=True
    ).astype("float32")

    index = faiss.IndexFlatIP(
        embeddings.shape[1]
    )

    index.add(embeddings)

    query = model.encode(
        [topic],
        convert_to_numpy=True,
        normalize_embeddings=True
    ).astype("float32")

    # STEP 2: Search a larger candidate pool.

    candidate_count = min(
        max(top_k * 3, 20),
        len(chunks)
    )

    scores, indices = index.search(
        query,
        candidate_count
    )

    question_query = is_question_query(topic)

    candidates = []

    # STEP 3: Query-aware relevance scoring.

    for similarity, i in zip(
        scores[0], indices[0]
    ):

        if i < 0:
            continue

        i = int(i)
        original_score = float(similarity)

        penalty = (
            0.0 if question_query
            else question_density_penalty(chunks[i])
        )

        candidates.append({
            "index": i,
            "text": chunks[i],
            "score": original_score,
            "adjusted_score": original_score - penalty
        })

    if not candidates:
        return []

    candidates.sort(
        key=lambda item: item["adjusted_score"],
        reverse=True
    )

    # STEP 4: Flexible relevance filtering.

    minimum_score = max(0.20, threshold)

    best_score = candidates[0]["adjusted_score"]

    dynamic_threshold = max(
        minimum_score,
        best_score - 0.25
    )

    selected = []

    for item in candidates:

        if item["adjusted_score"] < dynamic_threshold:
            continue

        if is_duplicate(
            item["text"],
            [x["text"] for x in selected]
        ):
            continue

        selected.append(item)

        if len(selected) >= top_k:
            break

    # Do not force irrelevant fallback content.

    if not selected:
        print("RAG: No sufficiently relevant chunks found.")
        return []

    # STEP 5: Expand relevant neighbouring context.

    selected_indices = {
        item["index"] for item in selected
    }

    seed_chunks = selected.copy()

    for item in seed_chunks:

        if len(selected) >= top_k:
            break

        for neighbour in [
            item["index"] + 1,
            item["index"] - 1
        ]:

            if len(selected) >= top_k:
                break

            if not 0 <= neighbour < len(chunks):
                continue

            if neighbour in selected_indices:
                continue

            similarity = float(
                np.dot(
                    embeddings[neighbour],
                    query[0]
                )
            )

            if similarity < minimum_score:
                continue

            if is_duplicate(
                chunks[neighbour],
                [x["text"] for x in selected]
            ):
                continue

            selected.append({
                "index": neighbour,
                "text": chunks[neighbour],
                "score": similarity,
                "adjusted_score": similarity
            })

            selected_indices.add(neighbour)

    # STEP 6: Restore original document order.

    selected.sort(
        key=lambda item: item["index"]
    )

    # STEP 7: Remove overlapping content.

    results = []
    previous_text = ""
    previous_index = -2

    for item in selected:

        text = normalize_text(item["text"])

        if item["index"] == previous_index + 1:
            text = remove_overlap(
                previous_text,
                text
            )

        previous_text = item["text"]
        previous_index = item["index"]

        if not text.strip():
            continue

        results.append({
            "text": text,
            "score": round(item["score"], 3)
        })

    print(
        f"RAG selected {len(results)} relevant chunks "
        f"from {len(chunks)} total chunks."
    )

    return results
