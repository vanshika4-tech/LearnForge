const express = require("express");
const cors = require("cors");
const pool = require("./db");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const { randomBytes, randomUUID, createHash } = require("node:crypto");
const extractDocumentText = require("./documentExtractor");
const bcrypt = require("bcrypt");
const cleanContent = require("./contentCleaner");
const app = express();
const allowedOrigins = (
  process.env.VOXPREP_WEB_ORIGINS ||
  "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:5175,http://127.0.0.1:5175,http://localhost:4173,http://127.0.0.1:4173"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "2mb" }));
const PORT = 5000;

const uploadDir = path.join(__dirname, "uploads");

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, randomUUID() + path.extname(file.originalname).toLowerCase());
  }
});

const supportedExtensions = new Set([
  ".pdf", ".pptx", ".docx", ".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"
]);
const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024, files: 1, fields: 2 },
  fileFilter(req, file, callback) {
    if (!supportedExtensions.has(path.extname(file.originalname).toLowerCase())) {
      return callback(Object.assign(new Error("Unsupported file format"), { status: 415 }));
    }
    callback(null, true);
  }
});

app.get("/uploads/audio/:filename", requireSession, async (req, res) => {
  const { filename } = req.params;
  const result = await pool.query(
    "SELECT filename FROM student_audio WHERE filename = $1 AND user_id = $2",
    [filename, req.userId]
  );
  if (!result.rowCount) return res.sendStatus(404);
  res.sendFile(result.rows[0].filename, { root: path.join(uploadDir, "audio"), cacheControl: false });
});

const sessions = new Map();
const sessionLifetime = 12 * 60 * 60 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const [token, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(token);
  }
}, 60_000).unref();

function startSession(user) {
  const token = randomBytes(32).toString("hex");
  sessions.set(token, { userId: user.id, expiresAt: Date.now() + sessionLifetime });
  return token;
}

function requireSession(req, res, next) {
  const token = req.get("Authorization")?.match(/^Bearer ([a-f0-9]{64})$/i)?.[1];
  const session = sessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    if (session) sessions.delete(token);
    return res.status(401).json({ success: false, message: "Sign in to continue" });
  }
  res.set("Cache-Control", "no-store");
  req.userId = session.userId;
  req.sessionToken = token;
  next();
}

app.post("/api/logout", requireSession, (req, res) => {
  sessions.delete(req.sessionToken);
  res.json({ success: true });
});

// HOME
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "LearnForge Backend is running!"
  });
});

// DATABASE TEST
app.get("/api/test-db", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");

    res.json({
      success: true,
      message: "PostgreSQL connected successfully!",
      time: result.rows[0].now
    });
  } catch (error) {
    console.error("Database Error:", error);

    res.status(500).json({
      success: false,
      message: "Database connection failed"
    });
  }
});

// SIGNUP
app.post("/api/signup", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (typeof name !== "string" || !name.trim() ||
        typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        typeof password !== "string") {
      return res.status(400).json({
        success: false,
        message: "Enter a name, valid email address, and password"
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters"
      });
    }

    if (Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({ success: false, message: "Password must be at most 72 UTF-8 bytes" });
    }

    const existingUser = await pool.query(
      "SELECT id FROM users WHERE email = $1",
      [email.toLowerCase().trim()]
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Email already registered"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const result = await pool.query(
      `INSERT INTO users (name, email, password)
       VALUES ($1, $2, $3)
       RETURNING id, name, email`,
      [name.trim(), email.toLowerCase().trim(), hashedPassword]
    );

    res.status(201).json({
      success: true,
      user: result.rows[0]
    });

  } catch (error) {
    if (error.code === "23505") {
      return res.status(409).json({ success: false, message: "Email already registered" });
    }
    console.error("Signup Error:", error);

    res.status(500).json({
      success: false,
      message: "Signup failed"
    });
  }
});

// LOGIN
app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (typeof email !== "string" || !email.trim() || typeof password !== "string" || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required"
      });
    }

    const result = await pool.query(
      "SELECT * FROM users WHERE email = $1",
      [email.toLowerCase().trim()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    const user = result.rows[0];

    const validPassword = await bcrypt.compare(
      password,
      user.password
    );

    if (!validPassword) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    res.json({
      success: true,
      token: startSession(user),
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });

  } catch (error) {
    console.error("Login Error:", error);

    res.status(500).json({
      success: false,
      message: "Login failed"
    });
  }
});

// GET SUBJECTS
app.get("/api/subjects", requireSession, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, name, description FROM subjects WHERE user_id = $1 ORDER BY id",
      [req.userId]
    );

    res.json({
      success: true,
      subjects: result.rows
    });

  } catch (error) {
    console.error("Subjects Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch subjects"
    });
  }
});

// ADD SUBJECT
app.post("/api/subjects", requireSession, async (req, res) => {
  try {
    const { name, description } = req.body;

    if (typeof name !== "string" || !name.trim() || (description != null && typeof description !== "string")) {
      return res.status(400).json({
        success: false,
        message: "Subject name is required"
      });
    }

    const result = await pool.query(
      `INSERT INTO subjects (name, description, user_id)
       VALUES ($1, $2, $3)
       RETURNING id, name, description`,
      [name.trim(), description?.trim() || null, req.userId]
    );

    res.status(201).json({
      success: true,
      subject: result.rows[0]
    });

  } catch (error) {
    console.error("Add Subject Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to add subject"
    });
  }
});

app.get("/api/documents", requireSession, async (req, res) => {
  const { subjectId } = req.query;
  if (!validDocumentId(subjectId)) {
    return res.status(400).json({ success: false, message: "Invalid subject ID" });
  }
  if (!await ownsSubject(req.userId, subjectId)) return subjectNotFound(res);
  const result = await pool.query(
    `SELECT id, file_name, created_at, kind, COALESCE(length(cleaned_text) > 0, false) AS processed
     FROM student_documents WHERE user_id = $1 AND subject_id = $2 ORDER BY id DESC`,
    [req.userId, subjectId]
  );
  res.json({ success: true, documents: result.rows });
});

// UPLOAD DOCUMENT
app.post("/api/upload", requireSession, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded"
      });
    }

    const { subjectId, kind = "notes" } = req.body;
    if (!validDocumentId(subjectId) || !["notes", "pyq"].includes(kind) ||
        (kind === "pyq" && path.extname(req.file.originalname).toLowerCase() !== ".pdf") || !req.file.size) {
      await fs.promises.unlink(req.file.path);
      return res.status(400).json({ success: false, message: "Select a subject and upload a non-empty file" });
    }

    const result = await pool.query(
      `INSERT INTO documents
       (user_id, subject_id, file_name, file_type, file_path, kind)
       SELECT $1, id, $3, $4, $5, $6
       FROM subjects WHERE id = $2 AND user_id = $1
       RETURNING id, subject_id, file_name, file_type, kind`,
      [
        req.userId,
        subjectId,
        req.file.originalname,
        req.file.mimetype,
        req.file.path,
        kind
      ]
    );

    if (!result.rowCount) {
      await fs.promises.unlink(req.file.path);
      return subjectNotFound(res);
    }
    res.status(201).json({
      success: true,
      message: "File uploaded successfully",
      document: result.rows[0]
    });

  } catch (error) {
    if (req.file) {
      await fs.promises.unlink(req.file.path).catch((cleanupError) => {
        if (cleanupError.code !== "ENOENT") console.error("Upload cleanup failed:", cleanupError);
      });
    }
    if (error.code === "23503") {
      return res.status(400).json({ success: false, message: "The selected subject is unavailable" });
    }
    console.error("Upload Error:", error);

    res.status(500).json({
      success: false,
      message: "File upload failed"
    });
  }
});

function validDocumentId(id) {
  return (typeof id === "number" || typeof id === "string") &&
    /^[1-9]\d*$/.test(id) && Number(id) <= 2147483647;
}

async function ownsSubject(userId, subjectId) {
  const result = await pool.query("SELECT 1 FROM subjects WHERE id = $1 AND user_id = $2", [subjectId, userId]);
  return result.rowCount === 1;
}

function subjectNotFound(res) {
  return res.status(404).json({ success: false, message: "Subject not found" });
}

const { generateTopics } = require("./documentTopics");

async function loadTopics(req, res, subjectId, documentId) {
  if (!validDocumentId(documentId) || !validDocumentId(subjectId)) {
    res.status(400).json({ message: "Select a subject and document." });
    return;
  }
  const result = await pool.query(
    "SELECT id, cleaned_text FROM student_documents WHERE user_id=$1 AND subject_id=$2 AND id=$3",
    [req.userId, subjectId, documentId]
  );
  if (!result.rowCount) {
    res.status(404).json({ message: "Document not found in this subject." });
    return;
  }
  const topics = generateTopics(result.rows[0]);
  if (!topics.length) {
    res.status(422).json({ message: "No clear topics found. Check that the document has readable headings or explanatory text." });
    return;
  }
  return topics;
}

app.get("/api/topics", requireSession, async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const topics = await loadTopics(req, res, req.query.subjectId, req.query.documentId);
  if (topics) res.json({ topics });
});

// Learn uses only evidence belonging to the selected, server-resolved topic.
function learnPassages(topic, text) {
  const passages = new Set(topic.excerpts);
  const lines = text.split(/\r?\n/).map(line => line.trim().replace(/\s+/g, " "));
  const start = lines.findIndex(line => line.includes(topic.excerpts[0]));
  if (start >= 0) {
    const first = lines[start];
    // Keep related bullets under one heading, stopping before another section.
    const bullet = /^(?:[\u2022-]|\d+[.)])\s+/;
    if (bullet.test(first) && !first.includes(topic.name)) {
      for (const line of lines.slice(start + 1, start + 6)) {
        if (!bullet.test(line) || !/[a-z]{3}/i.test(line) || /[?:]$/.test(line)) break;
        passages.add(line.replace(bullet, ""));
      }
    } else if (topic.excerpts.length === 1 && first.startsWith(topic.excerpts[0]) && first.length <= 900) {
      const rest = first.slice(topic.excerpts[0].length).trim();
      for (const sentence of rest.split(/(?<=[.!])\s+/)) {
        if (!sentence || /[?]|\([a-d]\)|^Q\s*\d/i.test(sentence) || !/[.!]$/.test(sentence)) break;
        passages.add(sentence);
      }
    }
  }
  return [...passages].slice(0, 6);
}

// The lecture service can return its source verbatim or an unrelated reply.
function learnExplanation(text, topic, chunks) {
  if (typeof text !== "string" || text.length > 4000) return null;
  const words = value => value.toLowerCase().match(/[\p{L}\p{M}\d]+/gu) || [];
  const source = words(chunks.join(" ")).join(" ");
  const vocabulary = new Set(words(topic.name + " " + source));
  const numbers = value => value.match(/\d+(?:\.\d+)?/g) || [];
  const sequences = chunks.map(chunk => "|" + numbers(chunk).join("|") + "|");
  const accepted = [];
  for (const sentence of text.trim().split(/\n+|(?<=[.!?])\s+/)) {
    const terms = words(sentence);
    if (terms.length < 6 || sentence.length > 600 || !/[.!]$/.test(sentence) ||
        /[?]|please provide|as an ai|understood|let's start|cannot generate|more information|^Q\s*\d/i.test(sentence) ||
        /\b(?:for example|for instance|imagine|suppose|consider the following)\b/i.test(sentence) ||
        source.includes(terms.join(" "))) continue;
    const values = numbers(sentence);
    if (values.length && !sequences.some(seq => seq.includes("|" + values.join("|") + "|"))) continue;
    const matched = terms.filter(term => vocabulary.has(term));
    const significant = terms.filter(term => term.length >= 5);
    if (significant.length && significant.filter(term => vocabulary.has(term)).length < significant.length / 2) continue;
    if (matched.length / terms.length < 0.65 || new Set(matched.filter(t => t.length >= 4)).size < 2) continue;
    if (!accepted.includes(sentence)) accepted.push(sentence);
  }
  return accepted.slice(0, 3).join(" ") || null;
}

app.post("/api/learn", requireSession, async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const { subjectId, documentId, topicId } = req.body || {};
  if (!validDocumentId(subjectId) || !validDocumentId(documentId) || typeof topicId !== "string") {
    return res.status(400).json({ message: "Select a document and topic first." });
  }
  const { rows } = await pool.query(
    "SELECT id, cleaned_text FROM student_documents WHERE user_id=$1 AND subject_id=$2 AND id=$3",
    [req.userId, subjectId, documentId]
  );
  const topic = rows[0] && generateTopics(rows[0]).find(item => item.id === topicId);
  if (!topic) return res.status(404).json({ message: "Topic unavailable. Reopen Important Topics to select it again." });

  const excerpts = learnPassages(topic, rows[0].cleaned_text);
  const result = { subjectId, documentId, topicId, excerpts, explanation: null };
  // Normalize typographic quotes for the local service only. Keep the source unchanged.
  const chunks = excerpts.map(s => s.replace(/[\u02bb\u02bc\u2018\u2019]/g, "'"));
  if ((chunks.join(" ").match(/\p{L}+/gu) || []).length < 10) {
    return res.json({ ...result, message: "There is too little explanatory text for a reliable explanation." });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180000);
  res.on("close", () => controller.abort());
  try {
    const response = await fetch("http://127.0.0.1:8001/generate-lecture", {
      method: "POST", headers: { "Content-Type": "application/json" },
      signal: controller.signal, body: JSON.stringify({ topic: topic.name, chunks })
    });
    if (!response.ok) throw new Error("Generation failed");
    const data = await response.json();
    const explanation = data.success === true && learnExplanation(data.text, topic, chunks);
    if (!explanation) return res.json({ ...result, message: "The AI returned no usable explanation supported by this topic.", retryable: true });
    res.json({ ...result, explanation });
  } catch {
    if (!res.destroyed) res.status(502).json({ ...result, message: "The explanation service is unavailable. Try again shortly.", retryable: true });
  } finally {
    clearTimeout(timer);
  }
});

const { generateBank, issue } = require("./quizBank");
const quizBanks = new Map();
const quizAttempts = new Map();

function keepQuiz(map, key, value, minutes) {
  map.set(key, value);
  setTimeout(() => { if (map.get(key) === value) map.delete(key); }, minutes * 60000).unref();
}

app.get("/api/quiz", requireSession, async (req, res) => {
  const { subjectId, documentId, topicKey } = req.query;
  if (!validDocumentId(subjectId) || !validDocumentId(documentId) || typeof topicKey !== "string") {
    return res.status(400).json({ message: "Select a subject, document and topic first." });
  }
  const { rows } = await pool.query(
    "SELECT id, file_name, kind, cleaned_text FROM student_documents WHERE user_id=$1 AND subject_id=$2 AND (id=$3 OR kind='pyq') ORDER BY id",
    [req.userId, subjectId, documentId]
  );
  const document = rows.find(d => d.id === Number(documentId));
  if (!document) return res.status(404).json({ message: "Document unavailable for this subject." });
  const topics = generateTopics(document);
  const topic = topics.find(t => t.id === topicKey);
  if (!topic) return res.status(404).json({ message: "This topic has changed. Select it again in Important Topics." });
  const papers = rows.filter(d => d !== document && d.kind === "pyq" && d.cleaned_text);
  const key = JSON.stringify([req.userId, subjectId, documentId, topicKey, papers.map(p =>
    [p.id, createHash("sha256").update(p.cleaned_text).digest("hex")])]);
  let pending = quizBanks.get(key);
  if (!pending) {
    pending = generateBank(document, topic, topics, papers);
    keepQuiz(quizBanks, key, pending, 10);
  }
  let bank;
  try {
    bank = await pending;
  } catch (err) {
    if (quizBanks.get(key) === pending) quizBanks.delete(key);
    console.error("Quiz retrieval:", err.code || err.message);
    return res.status(503).json({ message: "The local AI retriever could not prepare this quiz. Try again." });
  }
  if (res.destroyed) return;
  if (!bank.length) return res.status(422).json({
    message: "There is not enough reliable material to make a question with four distinct choices. Try another topic."
  });
  const attemptId = randomUUID();
  const questions = issue(bank);
  const context = { subjectId: Number(subjectId), documentId: document.id, topicKey, topicName: topic.name, fileName: document.file_name };
  keepQuiz(quizAttempts, attemptId, { userId: req.userId, context, questions }, 120);
  res.json({ ...context, attemptId, questions: questions.map(({q,o,difficulty,type}) => ({q,o,difficulty,type})) });
});

// EXTRACT DOCUMENT TEXT
app.get("/api/extract-text/:documentId", requireSession, async (req, res) => {
  try {
    const { documentId } = req.params;
    if (!validDocumentId(documentId)) {
      return res.status(400).json({ success: false, message: "Invalid document ID" });
    }

    const result = await pool.query(
      "SELECT * FROM student_documents WHERE id = $1 AND user_id = $2",
      [documentId, req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Document not found"
      });
    }

    const document = result.rows[0];

    const extracted = await extractDocumentText(
      document.file_path,
      document.file_name
    );

    res.json({
      success: true,
      documentId: document.id,
      fileName: document.file_name,
      extractionMethod: extracted.method,
      text: extracted.text
    });

  } catch (error) {
    console.error("Extraction Error:", error);

    res.status(500).json({
      success: false,
      message: "Text extraction failed"
    });
  }
});

// PREPROCESS TEXT
function preprocessText(text) {
  return cleanContent(text);
}

// PREPROCESS DOCUMENT
app.get("/api/preprocess/:documentId", requireSession, async (req, res) => {
  try {
    const { documentId } = req.params;
    if (!validDocumentId(documentId)) {
      return res.status(400).json({ success: false, message: "Invalid document ID" });
    }

    const result = await pool.query(
      "SELECT * FROM student_documents WHERE id = $1 AND user_id = $2",
      [documentId, req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Document not found"
      });
    }

    const document = result.rows[0];

    const extracted = await extractDocumentText(
      document.file_path,
      document.file_name
    );

    const extractedText = extracted.text || "";

    if (!extractedText.trim()) {
      return res.status(422).json({
        success: false,
        message: "No readable text found in document",
        extractionMethod: extracted.method
      });
    }

    const cleanedText = preprocessText(extractedText);

    await pool.query(
      `UPDATE documents SET cleaned_text = $1 WHERE id = $2 AND user_id = $3
       AND EXISTS (SELECT 1 FROM student_documents WHERE id = $2 AND user_id = $3)`,
      [cleanedText, documentId, req.userId]
    );

    res.json({
      success: true,
      documentId: document.id,
      fileName: document.file_name,
      extractionMethod: extracted.method,
      originalTextLength: extractedText.length,
      cleanedTextLength: cleanedText.length,
      cleanedText
    });

  } catch (error) {
    console.error("Preprocessing Error:", error);

    res.status(500).json({
      success: false,
      message: "Text preprocessing failed"
    });
  }
});

// TEXT CHUNKING

// TEXT CHUNKING - Sentence-aware with bounded size and sentence overlap
function chunkText(text, chunkSize = 1000, overlap = 150) {
  if (typeof text !== "string" || !text.trim()) {
    return [];
  }

  if (!Number.isInteger(chunkSize) || chunkSize < 1) {
    throw new Error("chunkSize must be a positive integer");
  }

  const normalizedText = text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();

  // Keep sentence punctuation attached to its sentence.
  // Newlines also act as boundaries for headings, bullets, and slide text.
  const sentences = normalizedText
    .match(/[^.!?।\n]+[.!?।]?/g)
    ?.map(sentence => sentence.trim())
    .filter(Boolean) || [];

  const chunks = [];
  let currentChunk = "";
  let previousSentences = [];

  function addLongSentence(sentence) {
    const words = sentence.split(/\s+/);
    let part = "";

    for (const word of words) {
      if (word.length > chunkSize) {
        if (part) chunks.push(part);
        let offset = 0;
        while (word.length - offset > chunkSize) {
          let end = offset + chunkSize;
          const code = word.charCodeAt(end - 1);
          if (code >= 0xD800 && code <= 0xDBFF && chunkSize > 1) end--;
          chunks.push(word.slice(offset, end));
          offset = end;
        }
        part = word.slice(offset);
      } else if (!part) {
        part = word;
      } else if (part.length + 1 + word.length <= chunkSize) {
        part += " " + word;
      } else {
        chunks.push(part);
        part = word;
      }
    }

    if (part) {
      currentChunk = part;
      previousSentences = [];
    }
  }

  for (const sentence of sentences) {
    if (sentence.length > chunkSize) {
      if (currentChunk) {
        chunks.push(currentChunk);
        currentChunk = "";
      }

      addLongSentence(sentence);
      continue;
    }

    const candidate = currentChunk
      ? currentChunk + " " + sentence
      : sentence;

    if (candidate.length <= chunkSize) {
      currentChunk = candidate;
      previousSentences.push(sentence);
    } else {
      if (currentChunk) {
        chunks.push(currentChunk);
      }

      // Carry forward only complete previous sentences, within the overlap
      // budget, and never let overlap push the next chunk past chunkSize.
      let overlapSentences = [];
      let overlapLength = 0;

      for (let i = previousSentences.length - 1; i >= 0; i--) {
        const previous = previousSentences[i];
        const nextLength = overlapLength
          ? previous.length + 1 + overlapLength
          : previous.length;

        if (nextLength > overlap || nextLength + 1 + sentence.length > chunkSize) {
          break;
        }

        overlapSentences.unshift(previous);
        overlapLength = nextLength;
      }

      currentChunk = [...overlapSentences, sentence].join(" ");
      previousSentences = [...overlapSentences, sentence];
    }
  }

  if (currentChunk) {
    chunks.push(currentChunk);
  }

  return chunks;
}


// SAVE DOCUMENT CHUNKS
app.get("/api/chunk/:documentId", requireSession, async (req, res) => {
  try {
    const { documentId } = req.params;
    if (!validDocumentId(documentId)) {
      return res.status(400).json({ success: false, message: "Invalid document ID" });
    }

    const result = await pool.query(
      `SELECT id, file_name, cleaned_text
       FROM student_documents
       WHERE id = $1 AND user_id = $2`,
      [documentId, req.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Document not found"
      });
    }

    const document = result.rows[0];

    if (!document.cleaned_text) {
      return res.status(400).json({
        success: false,
        message: "Cleaned text not found"
      });
    }

    const chunks = chunkText(document.cleaned_text);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const owned = await client.query(
        `SELECT documents.id FROM documents JOIN subjects
           ON subjects.id = documents.subject_id AND subjects.user_id = documents.user_id
         WHERE documents.id = $1 AND documents.user_id = $2 FOR UPDATE`,
        [documentId, req.userId]
      );
      if (!owned.rowCount) {
        await client.query("ROLLBACK");
        return res.status(404).json({ success: false, message: "Document not found" });
      }
      await client.query("DELETE FROM document_chunks WHERE document_id = $1", [documentId]);
      await client.query(
        `INSERT INTO document_chunks (document_id, chunk_number, chunk_text)
         SELECT $1, position::integer, value
         FROM unnest($2::text[]) WITH ORDINALITY AS chunk(value, position)`,
        [documentId, chunks]
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    res.json({
      success: true,
      documentId: document.id,
      fileName: document.file_name,
      totalChunks: chunks.length,
      chunks
    });

  } catch (error) {
    console.error("Chunking Error:", error);

    res.status(500).json({
      success: false,
      message: "Text chunking failed"
    });
  }
});

// GENERATE AI LECTURE USING LEARNFORGE LORA + RAG
// Audio jobs are private to one login and document. Share in-flight work on remount.
const audioJobs = new Map();
function audioJobKey(req) {
  const { subjectId, documentId, topicKey, topic } = req.body;
  return JSON.stringify([req.sessionToken, subjectId, documentId, topicKey, topic]);
}

function speechText(text) {
  return text.replace(/[\u02bb\u02bc\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, "-")
    .replace(/\s+/g, " ").trim();
}

async function prepareLecture(topic, chunks, document) {
  const response = await fetch("http://127.0.0.1:8001/generate-lecture", {
    method: "POST", signal: AbortSignal.timeout(180000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ topic: topic.name, chunks, language: "English" })
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    const detail = String(data.detail || "");
    const encoding = detail.match(/codec can't encode character '(\\U[\da-f]+)'/i);
    console.error("Audio lecture service:", response.status, encoding?.[0] || "Generation failed");
    if (encoding) throw new Error("The local lecture service cannot encode " + encoding[1] + ". Try again or choose another topic.");
    if (/no relevant/i.test(detail)) throw new Error("No relevant passages were retrieved for this topic.");
    throw new Error("The local lecture service failed (HTTP " + response.status + "). Try again.");
  }

  // Only allow original passages confirmed by retrieval for this exact request.
  const retrieved = (data.retrieved_context || []).map(item => speechText(item.text));
  const evidence = chunks.filter(chunk => retrieved.some(part => part.includes(chunk)));
  if (!evidence.length) throw new Error("The service did not return verifiable passages for this topic.");
  const raw = typeof data.text === "string" ? data.text.trim() : "";
  const placeholder = /please provide|sample lecture|as an ai|understood[.!]|placeholder|insert here|lecture structure|provide (the |more )?(source|context)/i.test(raw);
  const explanation = !placeholder && learnExplanation(raw, topic, evidence);
  const sourceOnly = !explanation;
  const parts = sourceOnly ? evidence : [explanation];
  const heading = topic.name.replace(/[.:]+$/, "") + ".";
  const text = [heading, ...parts].join("\n\n");
  if (text.length > 20000) throw new Error("The lecture is too long for the speech service.");
  return {
    lectureId: randomUUID(), title: topic.name, topic: topic.name, topicKey: topic.id,
    documentId: document.id, fileName: document.file_name, text, sourceOnly,
    message: sourceOnly ? (placeholder ? "The AI returned a prompt or sample instead of a lecture."
      : "The AI returned no new narration that could be verified against these passages.") : null
  };
}

app.post("/api/generate-lecture", requireSession, async (req, res) => {
  const { documentId, subjectId, topic, topicKey, custom, retry } = req.body || {};
  if (!validDocumentId(documentId) || !validDocumentId(subjectId) || typeof topic !== "string" ||
      !topic.trim() || topic.length > 120 || typeof topicKey !== "string" || !topicKey || topicKey.length > 120) {
    return res.status(400).json({ message: "Select a document and topic before starting the lecture." });
  }
  const { rows } = await pool.query(
    "SELECT id, file_name, cleaned_text FROM student_documents WHERE id=$1 AND user_id=$2 AND subject_id=$3 AND kind='notes'",
    [documentId, req.userId, subjectId]
  );
  const document = rows[0];
  if (!document) return res.status(404).json({ message: "These notes are unavailable in this subject." });
  const selected = generateTopics(document).find(item => item.id === topicKey && item.name === topic);
  let passages;
  if (selected) {
    passages = learnPassages(selected, document.cleaned_text);
  } else if (custom === true && topicKey === document.id + "-" + topic.slice(0, 108)) {
    passages = (document.cleaned_text || "").split(/\n+|(?<=[.!?])\s+/)
      .filter(line => line.toLowerCase().includes(topic.toLowerCase())).slice(0, 6);
  } else {
    return res.status(404).json({ message: "This topic no longer matches the document. Reopen Important Topics." });
  }
  const chunks = [...new Set(passages.map(speechText))].filter(s =>
    s.length >= 12 && !/^(?:Q\s*\d+|please provide|sample lecture|placeholder)|\?$|(?:\([a-d]\)\s.*){2}/i.test(s)
  );
  if (!chunks.length) return res.status(422).json({ message: "No readable lecture passages were found for this topic." });

  const key = audioJobKey(req);
  let job = audioJobs.get(key);
  if (!job || (retry && job.lecture?.sourceOnly && !job.audio)) {
    job = { pending: prepareLecture({ id: topicKey, name: topic }, chunks, document) };
    audioJobs.set(key, job);
    setTimeout(() => { if (audioJobs.get(key) === job) audioJobs.delete(key); }, 30 * 60000).unref();
  }
  try {
    job.lecture = await job.pending;
    res.json({ ...job.lecture, subjectId, success: true });
  } catch (error) {
    if (audioJobs.get(key) === job) audioJobs.delete(key);
    const message = error.name === "TimeoutError" ? "The lecture service timed out. Please retry." :
      error instanceof TypeError || error instanceof SyntaxError ? "Could not read a response from the local lecture service." : error.message;
    res.status(502).json({ message });
  }
});

async function synthesizeLecture(lecture, userId, subjectId, topicKey) {
  const {text,title,documentId,sourceOnly}=lecture;
  const response = await fetch("http://127.0.0.1:8000/generate", {
    method: "POST", signal: AbortSignal.timeout(120000),
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text })
  });
  const result = await response.json();
  if (!response.ok || !result.success || !/^[a-f0-9]{32}\.wav$/.test(result.filename) ||
      !Number.isFinite(result.durationSeconds) || result.durationSeconds <= 0) {
    throw new Error("Kokoro returned no playable audio (HTTP " + response.status + ").");
  }
  const filename = result.filename;
  const file = await fs.promises.stat(path.join(uploadDir, "audio", filename));
  if (file.size <= 44) throw new Error("Kokoro returned an empty recording.");
  await pool.query(
    "INSERT INTO student_audio (filename, user_id, subject_id, topic_key, playback) VALUES ($1, $2, $3, $4, $5)",
    [filename, userId, subjectId, topicKey, {documentId,title,text,sourceOnly,duration:result.durationSeconds,created:new Date().toISOString()}]
  );
  return { success: true, filename, audioUrl: "/uploads/audio/" + filename, durationSeconds: result.durationSeconds };
}

app.post("/api/generate-audio", requireSession, async (req, res) => {
  const { documentId, subjectId, topicKey, lectureId, useSource } = req.body || {};
  if (!validDocumentId(documentId) || !validDocumentId(subjectId)) {
    return res.status(400).json({ message: "Missing lecture context." });
  }
  const job = audioJobs.get(audioJobKey(req));
  if (!job?.lecture || job.lecture.lectureId !== lectureId || (job.lecture.sourceOnly && useSource !== true)) {
    return res.status(409).json({ message: "This lecture is unavailable or expired. Reload the lecture." });
  }
  const owned = await pool.query(
    "SELECT 1 FROM student_documents WHERE id=$1 AND user_id=$2 AND subject_id=$3 AND kind='notes'",
    [documentId, req.userId, subjectId]
  );
  if (!owned.rowCount) return res.status(404).json({ message: "The selected document is unavailable." });
  // Never synthesize arbitrary client-supplied text.
  job.audio ??= synthesizeLecture(job.lecture, req.userId, subjectId, topicKey)
    .catch(error => { job.audio = null; throw error; });
  try {
    res.json(await job.audio);
  } catch (error) {
    console.error("Audio generation failed:", error.code || error.name);
    res.status(502).json({ message: error.message.startsWith("Kokoro") ? error.message :
      error.name === "TimeoutError" ? "Kokoro timed out. Retry audio generation." :
      "Could not create or save the Kokoro recording. Retry audio generation." });
  }
});

require("./learningProgress")(app, pool, requireSession, uploadDir);

async function scoreQuiz(attemptId, attempt, answers) {
  const { userId, context, questions } = attempt;
  const { subjectId, topicKey, documentId } = context;
  const total = questions.length;
  const attempted = answers.filter(a => a !== null).length;
  const correct = questions.filter((q,i) => answers[i] === q.a).length;
  const score = Math.round(correct * 100 / total);
  const review = { ...context, attemptId, total, attempted, correct, incorrect: attempted - correct,
    unanswered: total - attempted, marks: correct, maximum: total, score, answers, questions };

  // The live schema may predate the optional JSONB review field in migration 002.
  const columns = await pool.query("SELECT 1 FROM pg_attribute WHERE attrelid='student_quiz_attempts'::regclass AND attname='review' AND atttypid='jsonb'::regtype AND NOT attisdropped");
  const extended = Boolean(columns.rowCount);
  const params = [userId, subjectId, attemptId, topicKey, score, documentId];
  if (extended) params.push(JSON.stringify(review));
  const saved = await pool.query(
    `INSERT INTO student_quiz_attempts (user_id,subject_id,attempt_id,topic_key,score${extended ? ",review" : ""})
     SELECT $1,$2,$3,$4,$5${extended ? ",$7::jsonb" : ""}
     WHERE EXISTS (SELECT 1 FROM student_documents WHERE user_id=$1 AND subject_id=$2 AND id=$6)
     ON CONFLICT (user_id,subject_id,attempt_id) DO NOTHING RETURNING completed_at`, params);
  if (!saved.rowCount) throw new Error("Attempt could not be committed");
  return { ...review, completedAt: saved.rows[0].completed_at };
}

app.post("/api/progress/quiz", requireSession, async (req, res) => {
  const { subjectId, documentId, topicKey, attemptId, answers } = req.body || {};
  const attempt = quizAttempts.get(attemptId);
  if (!attempt || attempt.userId !== req.userId) {
    return res.status(404).json({ message: "This attempt is unavailable or expired. Start a fresh quiz." });
  }
  const { context, questions } = attempt;
  if (subjectId !== context.subjectId || documentId !== context.documentId || topicKey !== context.topicKey ||
      !Array.isArray(answers) || answers.length !== questions.length ||
      !answers.every(a => a === null || (Number.isInteger(a) && a >= 0 && a < 4))) {
    return res.status(400).json({ message: "The topic, document or answers do not match this quiz." });
  }
  const selection = JSON.stringify(answers);
  if (attempt.selection && attempt.selection !== selection) {
    return res.status(409).json({ message: "This attempt already has a submission. Start a fresh quiz." });
  }
  if (!attempt.saved) {
    attempt.selection = selection;
    attempt.saved = scoreQuiz(attemptId, attempt, answers).catch(error => {
      delete attempt.selection;
      delete attempt.saved;
      throw error;
    });
  }
  try {
    res.json(await attempt.saved);
  } catch (error) {
    console.error("Quiz persistence:", error.code || error.message);
    res.status(503).json({ message: "Your result could not be saved. Your answers are still here. Please retry." });
  }
});

app.get("/api/progress", requireSession, async (req, res) => {
  const { subjectId } = req.query;
  if (!validDocumentId(subjectId)) {
    return res.status(400).json({ success: false, message: "Invalid subject ID" });
  }
  if (!await ownsSubject(req.userId, subjectId)) return subjectNotFound(res);
  const params = [req.userId, subjectId];
  const [quizzes, audio] = await Promise.all([
    pool.query(`SELECT topic_key, score, completed_at FROM student_quiz_attempts
      WHERE user_id = $1 AND subject_id = $2 ORDER BY completed_at DESC, attempt_id DESC`, params),
    pool.query(`SELECT topic_key, completed_at FROM student_audio
      WHERE user_id = $1 AND subject_id = $2 AND completed_at IS NOT NULL ORDER BY completed_at DESC`, params)
  ]);
  res.json({ quizzes: quizzes.rows, lectures: audio.rows });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ success: false, message: "Files must be at most 25 MB" });
  }
  if (error.status === 415) {
    return res.status(415).json({ success: false, message: "Unsupported file format" });
  }
  if (error instanceof multer.MulterError || error.status === 400) {
    return res.status(400).json({ success: false, message: "Invalid request data" });
  }
  if (error.status === 413) {
    return res.status(413).json({ success: false, message: "Request is too large" });
  }
  console.error("Request Error:", error);
  return res.status(500).json({ success: false, message: "Request failed" });
});

// START SERVER
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`LearnForge Backend running on http://localhost:${PORT}`);
  });
}

module.exports = app;