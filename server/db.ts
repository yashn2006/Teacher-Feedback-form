import pg from 'pg';
import { config } from './config';

// Return dates as 'YYYY-MM-DD' strings and numbers as JS numbers, which is what the frontend expects.
pg.types.setTypeParser(1082, (v) => v); // date
pg.types.setTypeParser(1700, (v) => parseFloat(v)); // numeric
pg.types.setTypeParser(20, (v) => parseInt(v, 10)); // bigint (counts)

let pool: pg.Pool | null = null;

function sslOption(): pg.PoolConfig['ssl'] {
  if (config.databaseSsl === 'disable') return false;
  if (config.databaseSsl === 'require') return { rejectUnauthorized: false };
  // auto
  try {
    const host = new URL(config.databaseUrl).hostname;
    const local = host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
    return local ? false : { rejectUnauthorized: false };
  } catch {
    return false;
  }
}

let mockWarned = false;

function emptyResult<T extends pg.QueryResultRow = any>(): pg.QueryResult<T> {
  return { rows: [], rowCount: 0, command: '', oid: 0, fields: [] } as pg.QueryResult<T>;
}

function getPool(): pg.Pool | null {
  if (!config.databaseUrl) {
    if (!mockWarned) {
      console.warn('[AI Studio] DB not connected — mock active');
      mockWarned = true;
    }
    return null;
  }
  if (!pool) {
    try {
      pool = new pg.Pool({
        connectionString: config.databaseUrl,
        ssl: sslOption(),
        max: config.dbPoolMax,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
      });
      pool.on('error', (err) => console.error('Postgres pool error:', err.message));
    } catch {
      if (!mockWarned) {
        console.warn('[AI Studio] DB not connected — mock active');
        mockWarned = true;
      }
      return null;
    }
  }
  return pool;
}

function createMockClient(): pg.PoolClient {
  return {
    query: async () => emptyResult(),
    release: () => {},
  } as unknown as pg.PoolClient;
}

export const db = {
  async query<T extends pg.QueryResultRow = any>(text: string, params?: unknown[]): Promise<pg.QueryResult<T>> {
    const activePool = getPool();
    if (!activePool) return emptyResult<T>();
    return activePool.query<T>(text, params as any[]);
  },

  /** Run several statements as one transaction. Rolls back if the callback throws. */
  async tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const activePool = getPool();
    if (!activePool) {
      const mockClient = createMockClient();
      try {
        return await fn(mockClient);
      } finally {
        mockClient.release();
      }
    }
    const client = await activePool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // ignore rollback failure, the original error matters more
      }
      throw err;
    } finally {
      client.release();
    }
  },

  async end() {
    if (pool) {
      await pool.end();
      pool = null;
    }
  },
};

export const TODAY_IN_INDIA_SQL = `(now() at time zone 'Asia/Kolkata')::date`;

/** Today's date in India as 'YYYY-MM-DD'. Form open/close dates are compared against this. */
export async function todayInIndia(): Promise<string> {
  if (!config.databaseUrl) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  }
  const { rows } = await db.query<{ today: string }>(
    `select (${TODAY_IN_INDIA_SQL})::text as today`
  );
  return rows[0]?.today ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}
