const fs = require("fs");
const path = require("path");
const { PDFParse } = require("pdf-parse");
const officeParser = require("officeparser");
const extractWithOCR = require("./ocr");

const IMAGE_EXTENSIONS = [
  ".png", ".jpg", ".jpeg", ".webp",
  ".bmp", ".tif", ".tiff"
];

async function extractDocumentText(filePath, fileName) {
  const extension = path.extname(fileName).toLowerCase();

  if (!fs.existsSync(filePath)) {
    throw new Error("Uploaded file not found");
  }

  // Normal PDF text extraction, with OCR fallback for scanned PDFs
  if (extension === ".pdf") {
    const parser = new PDFParse({
      data: fs.readFileSync(filePath)
    });

    let extractedText = "";

    try {
      const result = await parser.getText();
      extractedText = result.text || "";
    } finally {
      await parser.destroy();
    }

    if (extractedText.trim().length >= 30) {
      return {
        text: extractedText,
        method: "pdf-text"
      };
    }

    const ocrResult = await extractWithOCR(filePath);

    return {
      text: ocrResult.text.trim() ? ocrResult.text : extractedText,
      method: ocrResult.text.trim() ? "ocr-pdf" : "pdf-text"
    };
  }

  // PowerPoint and Word documents
  if (extension === ".pptx" || extension === ".docx") {
    const ast = await officeParser.parseOffice(filePath);
    const result = await ast.to("text");

    return {
      text: result.value || "",
      method: "office-parser"
    };
  }

  // Image OCR
  if (IMAGE_EXTENSIONS.includes(extension)) {
    const result = await extractWithOCR(filePath);

    return {
      text: result.text || "",
      method: "ocr-image"
    };
  }

  throw new Error("Unsupported file format: " + extension);
}

module.exports = extractDocumentText;
