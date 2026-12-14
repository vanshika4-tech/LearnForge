const path = require("path");
const fs = require("fs");
const { execFile } = require("child_process");

const PROJECT_ROOT = path.resolve(__dirname, "..");

const PYTHON = path.join(
  PROJECT_ROOT,
  "AI_Model",
  "ocr_venv",
  "Scripts",
  "python.exe"
);

const OCR_SCRIPT = path.join(
  PROJECT_ROOT,
  "AI_Model",
  "ocr_service.py"
);

function extractWithOCR(filePath) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(PYTHON)) {
      return reject(new Error("OCR Python environment not found"));
    }

    if (!fs.existsSync(OCR_SCRIPT)) {
      return reject(new Error("OCR service script not found"));
    }

    const cachePath = path.join(PROJECT_ROOT, ".cache", "paddle", "dataset");
    fs.mkdirSync(cachePath, { recursive: true });

    const env = {
      ...process.env,
      USERPROFILE: PROJECT_ROOT,
      HOME: PROJECT_ROOT
    };

    execFile(
      PYTHON,
      [OCR_SCRIPT, filePath],
      {
        cwd: PROJECT_ROOT,
        env,
        windowsHide: true,
        timeout: 120_000,
        maxBuffer: 50 * 1024 * 1024
      },
      (error, stdout, stderr) => {
        const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
        let result;

        try {
          result = JSON.parse(lines[lines.length - 1]);
        } catch {
          return reject(
            new Error("OCR output error: " + (stderr || stdout || "No output"))
          );
        }

        if (error || !result.success) {
          return reject(
            new Error(result.error || stderr || "OCR processing failed")
          );
        }

        resolve(result);
      }
    );
  });
}

module.exports = extractWithOCR;
