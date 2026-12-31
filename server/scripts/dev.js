// Development runner: ensures embedded PostgreSQL is up (reusing a detached
// instance across --watch restarts), initializes schema + seed, then boots API.
import path from 'path';
import net from 'net';
import { spawn } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 55432;
const DB = 'smartcare';
const USER = 'postgres';
const PASS = 'postgres';

process.env.DATABASE_URL = `postgresql://${USER}:${PASS}@localhost:${PORT}/${DB}`;
process.env.PGSSL = 'false';
process.env.CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

const canConnect = () => new Promise((resolve) => {
  const s = net.connect(PORT, '127.0.0.1');
  s.once('connect', () => { s.end(); resolve(true); });
  s.once('error', () => resolve(false));
  setTimeout(() => { s.destroy(); resolve(false); }, 2000);
});

const waitForPg = async (ms) => {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await canConnect()) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
};

if (!(await canConnect())) {
  console.log('[dev] Starting embedded PostgreSQL (detached)…');
  const child = spawn(process.execPath, [path.join(__dirname, 'pg.js')], {
    detached: true, stdio: 'ignore', cwd: path.join(__dirname, '..'),
  });
  child.unref();
  if (!(await waitForPg(60000))) {
    console.error('[dev] PostgreSQL failed to start within 60s');
    process.exit(1);
  }
} else {
  console.log(`[dev] PostgreSQL already running on port ${PORT}, reusing it.`);
}

// Postgres accepts TCP connections before it finishes crash recovery, so
// wait until a real query succeeds before running init/seed.
const { default: pg } = await import('pg');
const dbDeadline = Date.now() + 60000;
for (;;) {
  const probe = new pg.Client(process.env.DATABASE_URL);
  try {
    await probe.connect();
    await probe.query('SELECT 1');
    await probe.end();
    break;
  } catch (e) {
    if (Date.now() > dbDeadline) throw e;
    console.log('[dev] Database still starting, retrying…');
    await new Promise((r) => setTimeout(r, 2000));
    try { await probe.end(); } catch {}
  }
}

// Initialize schema and seed (scripts read DATABASE_URL from env)
const { done: initDone } = await import('./initDb.js');
await initDone;
const { done: seedDone } = await import('./seed.js');
await seedDone;

console.log('[dev] Starting SMARTCARE API…');
await import('../src/index.js');
