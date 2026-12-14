import os
os.environ["HF_HOME"] = os.path.join(
    os.path.dirname(__file__), "cache", "huggingface"
)

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from typing import List, Optional

from lecture_generator import generate_lecture
from rag_retriever import retrieve_chunks

app = FastAPI(title="VoxPrep LLM Service")


class LectureRequest(BaseModel):
    topic: str
    chunks: Optional[List[str]] = None
    sourceText: Optional[str] = ""
    language: str = "English"


def split_into_chunks(text, chunk_size=1000, overlap=100):
    chunks = []
    start = 0

    while start < len(text):
        end = start + chunk_size
        chunk = text[start:end].strip()

        if chunk:
            chunks.append(chunk)

        start += chunk_size - overlap

    return chunks


@app.get("/health")
def health():
    return {
        "success": True,
        "message": "VoxPrep RAG + LLM service running"
    }


@app.post("/generate-lecture")
def create_lecture(request: LectureRequest):
    try:
        chunks = request.chunks or []

        if not chunks and request.sourceText:
            chunks = split_into_chunks(request.sourceText)

        if not chunks:
            raise HTTPException(
                status_code=400,
                detail="Document content not found."
            )

        retrieved = retrieve_chunks(
            request.topic,
            chunks,
            top_k=8
        )

        if not retrieved:
            raise HTTPException(
                status_code=400,
                detail="No relevant document content found for this topic."
            )

        context = "\n\n".join(
            item["text"] for item in retrieved
        )

        lecture = generate_lecture(
            request.topic,
            context,
            request.language
        )

        return {
            "success": True,
            "title": request.topic + " - Audio Lecture",
            "text": lecture,
            "rag_enabled": True,
            "retrieved_chunks": len(retrieved),
            "retrieved_context": [
                {
                    "text": item["text"],
                    "score": round(item["score"], 3)
                }
                for item in retrieved
            ]
        }

    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(status_code=500, detail=str(error))