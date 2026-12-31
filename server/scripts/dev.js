// Development runner: starts an embedded PostgreSQL instance (no system
// install required), initializes schema + seed data, then boots the API.
// Data persists in ./data/pgdata across restarts.
import EmbeddedPostgres from 'embedded-postgres';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 55432;
const DB = 'smartcare';
const USER = 'postgres';
const PASS = 'postgres';

const pg = new EmbeddedPostgres({
  databaseDir: path.join(__dirname, '..', 'data', 'pgdata'),
  user: USER,
  password: PASS,
  port: PORT,
  persistent: true,
});

process.env.DATABASE_URL = `postgresql://${USER}:${PASS}@localhost:${PORT}/${DB}`;
process.env.PGSSL = 'false';
process.env.CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

// If a previous dev run left embedded Postgres alive, reuse it instead of
// failing on the stale postmaster.pid lock.
import net from 'net';
const pgAlreadyRunning = await new Promise((resolve) => {
  const s = net.connect(PORT, '127.0.0.1');
  s.once('connect', () => { s.end(); resolve(true); });
  s.once('error', () => resolve(false));
  setTimeout(() => { s.destroy(); resolve(false); }, 2000);
});

if (pgAlreadyRunning) {
  console.log(`[dev] PostgreSQL already running on port ${PORT}, reusing it.`);
} else {
  console.log('[dev] Starting embedded PostgreSQL…');
  try {
    await pg.initialise();
  } catch (e) {
    if (!/not empty|already/i.test(e.message)) throw e;
    console.log('[dev] Existing data directory found, skipping initdb.');
  }
  await pg.start();
  console.log(`[dev] PostgreSQL running on port ${PORT}`);

  try {
    await pg.createDatabase(DB);
  } catch { /* already exists */ }
}

// Initialize schema and seed (scripts read DATABASE_URL from env)
const { done: initDone } = await import('./initDb.js');
await initDone;
const { done: seedDone } = await import('./seed.js');
await seedDone;

console.log('[dev] Starting SMARTCARE API…');
await import('../src/index.js');
