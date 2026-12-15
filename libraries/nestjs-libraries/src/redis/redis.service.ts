import { PrismaClient } from '@prisma/client';

// Lazily create a small, separate pool: this module is also used outside Nest.
let client: PrismaClient | undefined;
function db() {
  if (!client) {
    const url = new URL(process.env.DATABASE_URL!);
    url.searchParams.set('connection_limit', '1');
    client = new PrismaClient({ datasources: { db: { url: url.toString() } } });
    const store = client;
    const cleanup = setInterval(() => {
      void store.$executeRaw`
        DELETE FROM "TransientStore"
        WHERE "expiresAt" <= NOW()
      `.catch((error) => console.error('Transient store cleanup failed', error));
    }, 60 * 60 * 1000);
    cleanup.unref();
  }
  return client;
}

class PostgresRedis {
  async get(key: string): Promise<string | null> {
    const rows = await db().$queryRaw<{ value: string }[]>`
      SELECT value FROM "TransientStore"
      WHERE key = ${key} AND ("expiresAt" IS NULL OR "expiresAt" > NOW()) AND kind = 'string'`;
    return rows[0]?.value ?? null;
  }

  async set(key: string, value: string, expiry?: 'EX', seconds?: number, condition?: 'NX'): Promise<'OK' | null> {
    const ttl = expiry === 'EX' ? seconds! : null;
    const rows = condition === 'NX'
      ? await db().$queryRaw<{ key: string }[]>`
      INSERT INTO "TransientStore" (key, value, kind, "expiresAt") VALUES (${key}, ${String(value)}, 'string', CASE WHEN ${ttl}::integer IS NULL THEN NULL ELSE NOW() + ${ttl}::integer * INTERVAL '1 second' END)
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, kind = EXCLUDED.kind, "expiresAt" = EXCLUDED."expiresAt"
      WHERE "TransientStore"."expiresAt" <= NOW()
      RETURNING key`
      : await db().$queryRaw<{ key: string }[]>`
      INSERT INTO "TransientStore" (key, value, kind, "expiresAt") VALUES (${key}, ${String(value)}, 'string', CASE WHEN ${ttl}::integer IS NULL THEN NULL ELSE NOW() + ${ttl}::integer * INTERVAL '1 second' END)
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, kind = EXCLUDED.kind, "expiresAt" = EXCLUDED."expiresAt"
      RETURNING key`;
    return rows.length ? 'OK' : null;
  }

  async del(key: string): Promise<number> {
    return db().$executeRaw`
      DELETE FROM "TransientStore"
      WHERE key = ${key} AND ("expiresAt" IS NULL OR "expiresAt" > NOW())`;
  }

  async rpush(key: string, value: string): Promise<number> {
    const rows = await db().$queryRaw<{ length: number }[]>`
      INSERT INTO "TransientStore" (key, value, kind, "expiresAt") VALUES (${key}, jsonb_build_array(${String(value)}::text)::text, 'list', NULL)
      ON CONFLICT (key) DO UPDATE SET value = CASE WHEN "TransientStore"."expiresAt" <= NOW() THEN EXCLUDED.value ELSE ("TransientStore".value::jsonb || EXCLUDED.value::jsonb)::text END, kind = 'list', "expiresAt" = CASE WHEN "TransientStore"."expiresAt" <= NOW() THEN NULL ELSE "TransientStore"."expiresAt" END
      RETURNING jsonb_array_length(value::jsonb) AS length`;
    return rows[0].length;
  }

  async lrange(key: string, start: number, end: number): Promise<string[]> {
    const rows = await db().$queryRaw<{ value: string }[]>`
      SELECT value FROM "TransientStore"
      WHERE key = ${key} AND kind = 'list' AND ("expiresAt" IS NULL OR "expiresAt" > NOW())`;
    if (!rows.length) return [];
    const list: string[] = JSON.parse(rows[0].value);
    const from = start < 0 ? Math.max(list.length + start, 0) : start;
    const to = end < 0 ? list.length + end : end;
    return to < 0 || from > to ? [] : list.slice(from, to + 1);
  }

  async expire(key: string, seconds: number): Promise<number> {
    return db().$executeRaw`
      UPDATE "TransientStore" SET "expiresAt" = NOW() + ${seconds}::integer * INTERVAL '1 second'
      WHERE key = ${key} AND ("expiresAt" IS NULL OR "expiresAt" > NOW())`;
  }
}

export const ioRedis = new PostgresRedis();
