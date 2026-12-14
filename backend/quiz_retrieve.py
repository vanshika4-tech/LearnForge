"""Quiz-only adapter to the project's unchanged local retriever."""
import contextlib
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "AI_Model"))
with contextlib.redirect_stdout(sys.stderr):
    from rag_retriever import retrieve_chunks

for line in sys.stdin:
    try:
        request = json.loads(line)
        selected = []
        with contextlib.redirect_stdout(sys.stderr):
            for batch in request["batches"]:
                results = retrieve_chunks(request["topic"], batch)
                for item in results:
                    if item["text"] in batch:
                        selected.append(item["text"])
        print(json.dumps(selected), flush=True)
    except Exception:
        print("null", flush=True)

