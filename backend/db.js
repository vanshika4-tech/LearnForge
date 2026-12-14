require("dotenv").config({
  path: require("path").join(__dirname, ".env")
});

const { Pool } = require("pg");

const pool = new Pool({
  user: process.env.PGUSER || "postgres",
  host: process.env.PGHOST || "localhost",
  database: process.env.PGDATABASE || "voxprep_db",
  password: process.env.PGPASSWORD,
  port: Number(process.env.PGPORT || 5432),
  connectionTimeoutMillis: 5000,
  statement_timeout: 30000
});

module.exports = pool;