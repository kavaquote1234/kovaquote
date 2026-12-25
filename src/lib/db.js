import { readdir, readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = () => process.env.DATABASE_URL?.trim() ?? "";
const published = () => (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
const cache = globalThis;

export async function sql(text, params = []) {
  if (databaseUrl() !== "") {
    cache.kovaPool ??= new pg.Pool({ connectionString: databaseUrl(), max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 });
    return (await cache.kovaPool.query(text, params)).rows;
  }
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (published() && !building) {
    throw new Error("DATABASE_URL is not set: declare the database in cursor-app.json and publish again");
  }
  cache.kovaLocal ??= startLocal().catch((error) => {
    cache.kovaLocal = undefined;
    throw error;
  });
  return (await (await cache.kovaLocal).query(text, params)).rows;
}

export async function withTransaction(fn) {
  if (databaseUrl() !== "") {
    cache.kovaPool ??= new pg.Pool({ connectionString: databaseUrl(), max: 5 });
    const client = await cache.kovaPool.connect();
    try {
      await client.query("BEGIN");
      const tx = {
        sql: async (text, params = []) => (await client.query(text, params)).rows,
      };
      const result = await fn(tx);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  const db = await (cache.kovaLocal ??= startLocal());
  return db.transaction(async (txDb) => {
    const tx = {
      sql: async (text, params = []) => (await txDb.query(text, params)).rows,
    };
    return fn(tx);
  });
}

async function startLocal() {
  const memory = process.env.PGLITE_MEMORY === "1" || process.env.NODE_ENV === "test";
  const db = new PGlite(memory || process.env.NODE_ENV === "production" ? undefined : ".pglite");
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set((await db.query("select name from schema_migrations")).rows.map((r) => r.name));
    const files = (await readdir("migrations").catch(() => [])).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(`migrations/${file}`, "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}

export async function closeLocalDb() {
  if (cache.kovaLocal) {
    const db = await cache.kovaLocal.catch(() => null);
    cache.kovaLocal = undefined;
    if (db) await db.close().catch(() => undefined);
  }
  if (cache.kovaPool) {
    await cache.kovaPool.end().catch(() => undefined);
    cache.kovaPool = undefined;
  }
}
