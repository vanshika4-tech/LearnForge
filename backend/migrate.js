const fs = require("node:fs/promises");
const path = require("node:path");

async function migrate(pool) {
  const client = await pool.connect();
  const directory = path.join(__dirname, "migrations");
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(918294531)");
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const applied = await client.query("SELECT version FROM schema_migrations");
    const versions = new Set(applied.rows.map((row) => row.version));
    const migrations = (await fs.readdir(directory)).filter((file) => /^\d+_.+[.]sql$/.test(file)).sort();
    for (const version of migrations) {
      if (versions.has(version)) continue;
      await client.query(await fs.readFile(path.join(directory, version), "utf8"));
      await client.query("INSERT INTO schema_migrations (version) VALUES ($1)", [version]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  const pool = require("./db");
  migrate(pool).then(() => console.log("Database migrations applied.")).catch((error) => {
    console.error(error);
    process.exitCode = 1;
  }).finally(() => pool.end());
}

module.exports = migrate;
