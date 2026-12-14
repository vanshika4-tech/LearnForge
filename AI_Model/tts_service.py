import os
from pathlib import Path

SERVICE_DIR = Path(__file__).resolve().parent
os.environ.setdefault("HF_HOME", str(SERVICE_DIR / "cache" / "huggingface"))

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from kokoro import KPipeline
import soundfile as sf
import numpy as np
import uuid

app = FastAPI(title="VoxPrep TTS Service")

ROOT = SERVICE_DIR.parent
AUDIO_DIR = ROOT / "backend" / "uploads" / "audio"
AUDIO_DIR.mkdir(parents=True, exist_ok=True)

pipeline = None
voice = None

class AudioRequest(BaseModel):
    text: str

@app.on_event("startup")
def load_model():
    global pipeline, voice
    print("Loading Kokoro English TTS model...")
    pipeline = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
    voice = pipeline.load_voice("af_heart")
    print("Kokoro TTS model loaded successfully!")

@app.get("/health")
def health():
    return {"success": True, "message": "VoxPrep TTS is running"}

@app.post("/generate")
def generate_audio(request: AudioRequest):
    if not request.text.strip():
        raise HTTPException(status_code=400, detail="Text cannot be empty")

    if len(request.text) > 20000:
        raise HTTPException(status_code=400, detail="Text is too long")

    try:
        audio_chunks = []

        generator = pipeline(
            request.text,
            voice=voice,
            speed=1
        )

        for _, _, audio in generator:
            audio_chunks.append(np.asarray(audio))

        if not audio_chunks:
            raise ValueError("No audio was generated")

        full_audio = np.concatenate(audio_chunks)

        filename = f"{uuid.uuid4().hex}.wav"
        filepath = AUDIO_DIR / filename

        sf.write(str(filepath), full_audio, 24000)

        return {
            "success": True,
            "filename": filename,
            "audioUrl": f"/uploads/audio/{filename}",
            "durationSeconds": round(len(full_audio) / 24000, 2)
        }

    except Exception as error:
        print("TTS Generation Error:", error)
        raise HTTPException(status_code=500, detail="Audio generation failed")
