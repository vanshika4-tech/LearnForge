const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");
const test = require("node:test");
const { Pool } = require("pg");
const pool = require("./db");
const migrate = require("./migrate");

test("isolates two students in HTTP routes, PostgreSQL and RAG inputs", async () => {
  const schema = "isolation_test_" + randomUUID().replaceAll("-", "");
  const audioFile = randomUUID().replaceAll("-", "") + ".wav";
  const testFiles = [];
  let fixturePool;
  let server;
  let schemaCreated = false;
  const realFetch = global.fetch;
  const originalQuery = pool.query;
  const originalConnect = pool.connect;
  const retrievals = [];

  try {
    await pool.query(`CREATE SCHEMA ${schema}`);
    schemaCreated = true;
    fixturePool = new Pool({ ...pool.options, password: pool.options.password, options: "-c search_path=" + schema });
    await fixturePool.query(`
      CREATE TABLE users (id serial PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL, password text NOT NULL);
      CREATE TABLE subjects (id serial PRIMARY KEY, name text NOT NULL, description text);
      CREATE TABLE documents (
        id serial PRIMARY KEY, user_id integer REFERENCES users(id), subject_id integer REFERENCES subjects(id),
        file_name text NOT NULL, file_type text, file_path text, cleaned_text text, created_at timestamptz DEFAULT now()
      );
      CREATE TABLE document_chunks (document_id integer REFERENCES documents(id), chunk_number integer, chunk_text text);
      INSERT INTO subjects (name) VALUES ('Legacy subject');
      INSERT INTO documents (subject_id, file_name) VALUES (1, 'Legacy document');
    `);
    await migrate(fixturePool);
    await migrate(fixturePool);
    const legacy = await fixturePool.query("SELECT user_id, kind FROM documents WHERE id = 1");
    assert.deepEqual(legacy.rows, [{ user_id: null, kind: null }]);
    const migrations = (await fs.readdir(path.join(__dirname, "migrations"))).filter(name => /^\d+_.+\.sql$/.test(name));
    assert.equal(Number((await fixturePool.query("SELECT count(*) AS total FROM schema_migrations")).rows[0].total), migrations.length);

    pool.query = fixturePool.query.bind(fixturePool);
    pool.connect = fixturePool.connect.bind(fixturePool);
    global.fetch = async (url, options) => {
      assert.match(String(url), /^http:\/\/127[.]0[.]0[.]1:800[01]\//);
      if (String(url).includes("8001")) {
        retrievals.push(JSON.parse(options.body).chunks);
        return Response.json({ success: true, text: "Test lecture" });
      }
      return Response.json({ success: true, filename: audioFile, durationSeconds: 1 });
    };

    const app = require("./server");
    await new Promise((resolve, reject) => {
      server = app.listen(0, "127.0.0.1", resolve);
      server.once("error", reject);
    });
    async function request(route, status, { token, body, method = body ? "POST" : "GET" } = {}) {
      const headers = { Connection: "close" };
      if (token) headers.Authorization = "Bearer " + token;
      if (body && !(body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(body);
      }
      const response = await realFetch("http://127.0.0.1:" + server.address().port + route, { method, headers, body, signal: AbortSignal.timeout(15000) });
      assert.equal(response.status, status, route);
      const text = await response.text();
      return response.headers.get("content-type")?.includes("application/json") ? JSON.parse(text) : text;
    }
    const signup = async (student) => {
      const credentials = { email: student + "@example.invalid", password: "isolation-test-password" };
      const account = await request("/api/signup", 201, { body: { name: student, ...credentials } });
      assert.equal(account.token, undefined);
      await request("/api/subjects", 401);
      await request("/api/login", 401, { body: { ...credentials, password: "incorrect-password" } });
      const session = await request("/api/login", 200, { body: credentials });
      assert.equal(session.user.id, account.user.id);
      assert.ok(session.token);
      return session;
    };
    const alice = await signup("alice");
    const bob = await signup("bob");
    const createSubject = (student) => request("/api/subjects", 201, { token: student.token, body: { name: "DBMS", userId: 999 } });
    const { subject: a } = await createSubject(alice);
    const { subject: b } = await createSubject(bob);
    const { subject: other } = await createSubject(alice);
    assert.deepEqual((await request("/api/subjects", 200, { token: bob.token })).subjects.map((subject) => subject.id), [b.id]);
    assert.deepEqual((await request("/api/subjects", 200, { token: alice.token })).subjects.map((subject) => subject.id), [a.id, other.id]);
    await request("/api/subjects", 401);
    await request("/api/documents?subjectId=1", 404, { token: alice.token });
    await request("/api/documents?subjectId=" + a.id, 404, { token: bob.token });

    const upload = async (student, subjectId, kind, status = 201) => {
      const body = new FormData();
      body.set("file", new Blob(["test fixture"], { type: "application/pdf" }), kind + ".pdf");
      body.set("subjectId", subjectId);
      body.set("kind", kind);
      const result = await request("/api/upload", status, { token: student.token, body });
      if (status !== 201) return;
      const saved = await fixturePool.query("SELECT file_path FROM documents WHERE id = $1", [result.document.id]);
      testFiles.push(saved.rows[0].file_path);
      return result.document.id;
    };
    await upload(bob, a.id, "notes", 404);
    await upload(alice, 1, "pyq", 404);
    const note = await upload(alice, a.id, "notes");
    const paper = await upload(alice, a.id, "pyq");
    const bobNote = await upload(bob, b.id, "notes");
    const listed = await request("/api/documents?subjectId=" + a.id, 200, { token: alice.token });
    assert.deepEqual(listed.documents.map(({ id, kind }) => [id, kind]), [[paper, "pyq"], [note, "notes"]]);
    assert.deepEqual((await request("/api/documents?subjectId=" + b.id, 200, { token: bob.token })).documents.map((doc) => doc.id), [bobNote]);
    for (const id of [note, paper, 1]) {
      for (const route of ["extract-text", "preprocess", "chunk"]) {
        await request("/api/" + route + "/" + id, 404, { token: bob.token });
      }
    }
    await assert.rejects(fixturePool.query(
      "INSERT INTO documents (user_id, subject_id, file_name) VALUES ($1, $2, 'invalid')",
      [bob.user.id, a.id]
    ), { code: "23503" });

    await fixturePool.query(
      "INSERT INTO document_chunks VALUES ($1, 1, 'Alice source'), ($2, 1, 'Bob source'), ($3, 1, 'Alice PYQ')",
      [note, bobNote, paper]
    );
    const lecture = (student, subjectId, documentId, status) => request("/api/generate-lecture", status, {
      token: student.token, body: { documentId, subjectId, topic: "Normalization" }
    });
    await lecture(bob, b.id, note, 404);
    await lecture(bob, a.id, note, 404);
    await lecture(alice, other.id, note, 404);
    await lecture(alice, a.id, paper, 404);
    await lecture(alice, a.id, note, 200);
    await lecture(bob, b.id, bobNote, 200);
    assert.deepEqual(retrievals, [["Alice source"], ["Bob source"]]);

    await request("/api/generate-audio", 404, { token: bob.token, body: { subjectId: a.id, topicKey: "norm", text: "Lecture" } });
    const { audioUrl } = await request("/api/generate-audio", 200, { token: alice.token, body: { subjectId: a.id, topicKey: "norm", text: "Lecture" } });
    const audioPath = path.join(__dirname, "uploads", "audio", audioFile);
    await fs.mkdir(path.dirname(audioPath), { recursive: true });
    await fs.writeFile(audioPath, "RIFF test", { flag: "wx" });
    testFiles.push(audioPath);
    await request(audioUrl, 401);
    await request(audioUrl, 404, { token: bob.token });
    assert.equal(await request(audioUrl, 200, { token: alice.token }), "RIFF test");
    const complete = "/api/progress/audio/" + audioFile;
    await request(complete, 404, { token: bob.token, method: "POST" });
    await request(complete, 204, { token: alice.token, method: "POST" });
    await request(complete, 204, { token: alice.token, method: "POST" });

    const topicRoute = (subjectId, documentId) => "/api/topics?" + new URLSearchParams({ subjectId, documentId });
    await request(topicRoute(a.id, note), 401);
    await request(topicRoute(a.id, note), 404, { token: bob.token });
    await request(topicRoute(other.id, note), 404, { token: alice.token });
    await request(topicRoute(a.id, note), 422, { token: alice.token });

    // Exercise real files when supplied, without storing copies in the repository.
    const inputs = JSON.parse(process.env.TOPIC_TEST_FILES || "[]");
    const seen = new Set();
    const sources = [];
    for (const input of inputs) {
      const { subject } = await request("/api/subjects", 201, {
        token: alice.token, body: { name: path.parse(input.name).name }
      });
      const body = new FormData();
      body.set("file", new Blob([await fs.readFile(input.path)]), input.name);
      body.set("subjectId", subject.id);
      body.set("kind", input.name.endsWith(".pdf") ? "pyq" : "notes");
      const { document } = await request("/api/upload", 201, { token: alice.token, body });
      testFiles.push((await fixturePool.query("SELECT file_path FROM documents WHERE id=$1", [document.id])).rows[0].file_path);
      const { cleanedText } = await request("/api/preprocess/" + document.id, 200, { token: alice.token });
      const route = topicRoute(subject.id, document.id);
      const { topics } = await request(route, 200, { token: alice.token });
      await request(route, 404, { token: bob.token });
      await request(topicRoute(a.id, document.id), 404, { token: alice.token });
      sources.push(cleanedText);
      const source = cleanedText.replace(/\s+/g, " ");
      assert.ok(topics.length);
      for (const t of topics) {
        assert.ok(source.includes(t.name) && source.includes(t.desc));
        assert.ok(t.excerpts.every(part => source.includes(part)));
        assert.ok(!seen.has(t.id));
        seen.add(t.id);
      }
      console.log(input.name, topics.length, topics.slice(0, 4).map(t => t.name));
    }

    const text = sources[0] || await fs.readFile(path.join(__dirname, "documentTopics.js"), "utf8");
    await fixturePool.query("UPDATE documents SET cleaned_text=$1 WHERE id=$2", [text, note]);
    const { topics } = await request(topicRoute(a.id, note), 200, { token: alice.token });
    const topicKey = topics[0].id;
    if (sources.length > 1) {
      await fixturePool.query("UPDATE documents SET cleaned_text=$1 WHERE id=$2", [sources[1], paper]);
      const second = await request(topicRoute(a.id, paper), 200, { token: alice.token });
      assert.ok(second.topics.every(t => sources[1].replace(/\s+/g, " ").includes(t.desc)));
      assert.deepEqual((await request(topicRoute(a.id, note), 200, { token: alice.token })).topics, topics);
      assert.ok(second.topics.every(t => !topics.some(first => first.id === t.id)));
    }
    const { questions } = await request("/api/quiz?" + new URLSearchParams({
      subjectId: a.id, documentId: note, topicKey
    }), 200, { token: alice.token });
    assert.ok(questions.length);
    const attempt = { subjectId: a.id, documentId: note, attemptId: randomUUID(), topicKey, answers: questions.map(q => q.a) };
    await request("/api/progress/quiz", 404, { token: bob.token, body: attempt });
    if (sources.length > 1) {
      await request("/api/progress/quiz", 400, { token: alice.token, body: { ...attempt, documentId: paper } });
    }
    await request("/api/progress/quiz", 200, { token: alice.token, body: attempt });
    await request("/api/progress/quiz", 200, { token: alice.token, body: attempt });
    await request("/api/progress?subjectId=" + a.id, 404, { token: bob.token });
    assert.deepEqual(await request("/api/progress?subjectId=" + b.id, 200, { token: bob.token }), { quizzes: [], lectures: [] });
    assert.deepEqual(await request("/api/progress?subjectId=" + other.id, 200, { token: alice.token }), { quizzes: [], lectures: [] });
    const progress = await request("/api/progress?subjectId=" + a.id, 200, { token: alice.token });
    assert.equal(progress.quizzes.length, 1);
    assert.equal(progress.quizzes[0].score, 100);
    assert.equal(progress.lectures.length, 1);
  } finally {
    if (server) await new Promise((resolve) => server.close(resolve));
    global.fetch = realFetch;
    pool.query = originalQuery;
    pool.connect = originalConnect;
    for (const file of testFiles) await fs.unlink(file);
    if (fixturePool) await fixturePool.end();
    if (schemaCreated) await pool.query(`DROP SCHEMA ${schema} CASCADE`);
    await pool.end();
  }
});
