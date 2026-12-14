import sys
import json
import logging
import contextlib
import io
from pathlib import Path

def main():
    if len(sys.argv) < 2:
        raise ValueError("File path missing")

    file_path = Path(sys.argv[1]).resolve()

    if not file_path.is_file():
        raise FileNotFoundError(str(file_path))

    logging.disable(logging.CRITICAL)

    with contextlib.redirect_stdout(io.StringIO()):
        from paddleocr import PaddleOCR

        ocr = PaddleOCR(
            lang="en",
            use_doc_orientation_classify=False,
            use_doc_unwarping=False,
            use_textline_orientation=False
        )

        results = list(ocr.predict(input=str(file_path)))

    all_text = []
    pages = []

    for item in results:
        data = item.json
        if isinstance(data, str):
            data = json.loads(data)

        res = data.get("res", data)
        texts = res.get("rec_texts", [])
        page_text = "\n".join(texts)

        pages.append({
            "page_index": res.get("page_index"),
            "text": page_text
        })

        if page_text.strip():
            all_text.append(page_text)

    print(json.dumps({
        "success": True,
        "text": "\n\n".join(all_text),
        "pages": pages
    }, ensure_ascii=False))

if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(json.dumps({
            "success": False,
            "error": str(error)
        }))
        sys.exit(1)
