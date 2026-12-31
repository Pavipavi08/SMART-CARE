// Standalone embedded-Postgres runner. Started detached by dev.js so the
// database survives `node --watch` restarts of the API.
import EmbeddedPostgres from 'embedded-postgres';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 55432;
const DB = 'smartcare';

const pg = new EmbeddedPostgres({
  databaseDir: path.join(__dirname, '..', 'data', 'pgdata'),
  user: 'postgres',
  password: 'postgres',
  port: PORT,
  persistent: true,
});

try {
  await pg.initialise();
} catch (e) {
  if (!/not empty|already/i.test(e.message)) throw e;
}
await pg.start();
console.log(`[pg] PostgreSQL running on port ${PORT}`);
try { await pg.createDatabase(DB); } catch { /* exists */ }

// Keep this process alive so the postgres child stays up.
setInterval(() => {}, 60000);
