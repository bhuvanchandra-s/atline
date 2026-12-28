import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const sqlHost = process.env['SQL_HOST'] ?? '';
    const isLocalHost = !sqlHost || sqlHost === 'localhost' || sqlHost === '127.0.0.1';
    const useSsl = process.env['SQL_SSL'] === 'true' ? true : process.env['SQL_SSL'] === 'false' ? false : !isLocalHost;

    global._postgresPool = new Pool({
      host: sqlHost,
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: 12,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
