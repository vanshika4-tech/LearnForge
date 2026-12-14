import re
import numpy as np
import faiss

from rank_bm25 import BM25Okapi
from rag_retriever import model


STOPWORDS = {
    "a", "an", "the", "is", "are", "was", "were",
    "of", "in", "on", "to", "for", "and", "or",
    "me", "my", "you", "it", "this", "that",
    "explain", "describe", "give", "tell",
    "document", "uploaded", "please", "about"
}


def tokenize(text):
    return [
        word for word in re.findall(r"\w+", text.lower())
        if word not in STOPWORDS
    ]


def detect_query_intent(query):
    query = query.lower()

    if re.search(
        r"\b(?:mcqs?|pyqs?|quiz|practice|exercises?|question bank)\b",
        query
    ):
        return "question"

    if re.search(
        r"\b(?:solve|answer)\b.*\b(?:questions?|problems?)\b",
        query
    ):
        return "question"

    if re.search(
        r"\b(?:examples?|illustrations?)\b", query
    ):
        return "example"

    return "theory"


def is_broad_query(query):
    return bool(re.search(
        r"\b(?:all|different types|types of|overview|"
        r"complete|entire|summarize|summary|"
        r"various|every)\b",
        query.lower()
    ))


def filter_chunks(chunks, intent):
    valid = [
        c for c in chunks
        if isinstance(c, dict)
        and c.get("text", "").strip()
        and c.get("type") != "metadata"
    ]

    if intent == "question":
        return [
            c for c in valid
            if c.get("type") == "question"
        ]

    if intent == "example":
        return [
            c for c in valid
            if c.get("type") in (
                "example", "theory", "unknown"
            )
        ]

    return [
        c for c in valid
        if c.get("type") in ("theory", "unknown")
    ]


def heading_score(query, text):
    lines = text.strip().splitlines()

    if not lines:
        return 0.0

    heading = lines[0]

    query_words = set(tokenize(query))
    heading_words = set(tokenize(heading))

    if not query_words:
        return 0.0

    matched = query_words & heading_words

    return len(matched) / len(query_words)


def retrieve_hybrid(
    topic,
    chunks,
    top_k=8,
    min_semantic_score=0.25,
    rrf_k=60
):

    if not topic.strip() or not chunks or top_k <= 0:
        return []

    intent = detect_query_intent(topic)
    broad_query = is_broad_query(topic)

    candidates = filter_chunks(chunks, intent)

    print("Query intent:", intent)
    print("Broad query:", broad_query)
    print("Candidate chunks:", len(candidates))

    if not candidates:
        return []

    texts = [c["text"] for c in candidates]

    # 1. BM25 keyword retrieval

    corpus = [tokenize(text) for text in texts]

    if any(corpus):
        bm25 = BM25Okapi(corpus)

        keyword_scores = np.maximum(
            bm25.get_scores(tokenize(topic)),
            0.0
        )
    else:
        keyword_scores = np.zeros(len(candidates))

    max_keyword = float(np.max(keyword_scores))

    if max_keyword > 0:
        normalized_keywords = (
            keyword_scores / max_keyword
        )
    else:
        normalized_keywords = np.zeros(
            len(candidates)
        )

    # 2. FAISS semantic retrieval

    embeddings = model.encode(
        texts,
        convert_to_numpy=True,
        normalize_embeddings=True
    ).astype("float32")

    query_embedding = model.encode(
        [topic],
        convert_to_numpy=True,
        normalize_embeddings=True
    ).astype("float32")

    index = faiss.IndexFlatIP(
        embeddings.shape[1]
    )

    index.add(embeddings)

    scores, indices = index.search(
        query_embedding,
        len(candidates)
    )

    semantic_scores = {
        int(idx): float(score)
        for idx, score in zip(
            indices[0], scores[0]
        )
        if idx >= 0
    }

    best_semantic = max(
        semantic_scores.values(),
        default=-1.0
    )

    # 3. Reject unrelated queries

    if best_semantic < min_semantic_score:
        print("No relevant context found.")
        return []

    # 4. Dynamic relevance threshold

    if intent == "question":
        margin = 0.20

    elif broad_query:
        margin = 0.25

    else:
        margin = 0.15

    dynamic_threshold = max(
        min_semantic_score,
        best_semantic - margin
    )

    print(
        "Dynamic threshold:",
        round(dynamic_threshold, 4)
    )

    # 5. Weighted reranking

    results = []

    for idx, chunk in enumerate(candidates):

        semantic = semantic_scores.get(
            idx, -1.0
        )

        if semantic < dynamic_threshold:
            continue

        keyword = float(
            normalized_keywords[idx]
        )

        heading = heading_score(
            topic, chunk["text"]
        )

        if intent == "question":

            final_score = (
                0.70 * semantic
                + 0.30 * keyword
            )

        else:

            final_score = (
                0.55 * semantic
                + 0.20 * keyword
                + 0.25 * heading
            )

        if (
            intent == "example"
            and chunk.get("type") == "example"
        ):
            final_score += 0.10

        results.append({
            "id": chunk.get("id"),
            "blockId": chunk.get("blockId"),
            "type": chunk.get("type"),
            "text": chunk["text"],
            "semantic_score": round(semantic, 4),
            "bm25_score": round(
                float(keyword_scores[idx]), 4
            ),
            "heading_score": round(heading, 4),
            "hybrid_score": round(final_score, 6)
        })

    results.sort(
        key=lambda x: (
            x["hybrid_score"],
            x["semantic_score"]
        ),
        reverse=True
    )

    # 6. Adaptive top-k

    if intent == "question" or broad_query:
        limit = top_k

    elif intent == "example":
        limit = min(top_k, 3)

    else:
        limit = min(top_k, 3)

    selected = results[:limit]

    print(
        f"Hybrid RAG V2 selected {len(selected)} "
        f"chunks from {len(chunks)} total chunks."
    )

    return selected