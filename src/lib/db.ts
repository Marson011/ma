import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

type Cache = {
  pool?: pg.Pool;
  local?: Promise<PGlite>;
  chain?: Promise<unknown>;
  depth?: number;
};

const cache: Cache = ((globalThis as typeof globalThis & { __maDb?: Cache }).__maDb ??= {});

export type Query = <T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<T[]>;

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const prev = cache.chain ?? Promise.resolve();
  const run = prev.then(fn, fn);
  cache.chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function getLocal(): Promise<PGlite> {
  cache.local ??= startLocal().catch((error: unknown) => {
    cache.local = undefined;
    throw error;
  });
  return cache.local;
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite();
  const dir = path.join(process.cwd(), "migrations");
  const files = (await readdir(dir).catch(() => [] as string[]))
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(path.join(dir, file), "utf8"));
  }
  return db;
}

function pool(): pg.Pool {
  cache.pool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
  return cache.pool;
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    return (await pool().query(text, params)).rows as T[];
  }
  if ((cache.depth ?? 0) > 0) {
    throw new Error("sql() called inside a local transaction; use the transaction query");
  }
  return enqueue(async () => {
    const db = await getLocal();
    return (await db.query<T>(text, params)).rows as T[];
  });
}

export async function withTransaction<T>(fn: (query: Query) => Promise<T>): Promise<T> {
  if (databaseUrl !== "") {
    const client = await pool().connect();
    const query: Query = async <Row = Record<string, unknown>,>(text: string, params: unknown[] = []) =>
      (await client.query(text, params)).rows as Row[];
    try {
      await client.query("begin");
      const result = await fn(query);
      await client.query("commit");
      return result;
    } catch (error) {
      try {
        await client.query("rollback");
      } catch {
        /* transaction already aborted */
      }
      throw error;
    } finally {
      client.release();
    }
  }

  return enqueue(async () => {
    const db = await getLocal();
    const query: Query = async <Row = Record<string, unknown>,>(text: string, params: unknown[] = []) =>
      (await db.query<Row>(text, params)).rows as Row[];
    cache.depth = (cache.depth ?? 0) + 1;
    await db.exec("begin");
    try {
      const result = await fn(query);
      await db.exec("commit");
      return result;
    } catch (error) {
      try {
        await db.exec("rollback");
      } catch {
        /* transaction already aborted */
      }
      throw error;
    } finally {
      cache.depth = Math.max(0, (cache.depth ?? 1) - 1);
    }
  });
}
