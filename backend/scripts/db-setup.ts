import '../src/core/load-env';
import pg from 'pg';

async function connect(url: URL) {
  const client = new pg.Client({ connectionString: url.href, connectionTimeoutMillis: 5_000 });
  await client.connect();
  return client;
}

function explain(error: unknown, url: URL) {
  const { code, message } = error as { code?: string; message: string };
  if (code === '28P01') return 'Wrong user or password. Fix DATABASE_URL in backend/.env.';
  if (code === 'ECONNREFUSED') return `PostgreSQL is not running on ${url.host}.`;
  return message;
}

const raw = process.env.DATABASE_URL;
if (!raw || raw.includes('YOUR_PASSWORD')) {
  console.error('Set your PostgreSQL password in backend/.env (DATABASE_URL) first.');
  process.exit(1);
}

const url = new URL(raw);
const database = decodeURIComponent(url.pathname.slice(1));

try {
  let client: pg.Client;
  try {
    client = await connect(url);
  } catch (error) {
    if ((error as { code?: string }).code !== '3D000') throw error;
    const adminUrl = new URL(url);
    adminUrl.pathname = '/postgres';
    const admin = await connect(adminUrl);
    await admin.query(`CREATE DATABASE "${database.replaceAll('"', '""')}"`);
    await admin.end();
    console.log(`Created database "${database}".`);
    client = await connect(url);
  }

  const { rows } = await client.query<{ server_version: string }>('SHOW server_version');
  console.log(`Connected to "${database}" on PostgreSQL ${rows[0]?.server_version}.`);
  await client.end();
} catch (error) {
  console.error(`Database connection failed: ${explain(error, url)}`);
  process.exit(1);
}
