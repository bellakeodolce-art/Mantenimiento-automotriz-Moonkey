require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { sql, config, withTransaction } = require('../src/db');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'sql', 'migrations');

async function ensureMigrationsTable(pool) {
  await pool.request().query(`
    IF OBJECT_ID(N'dbo.SchemaMigrations', N'U') IS NULL
    CREATE TABLE dbo.SchemaMigrations (
      Version   NVARCHAR(120) NOT NULL CONSTRAINT PK_SchemaMigrations PRIMARY KEY,
      AppliedAt DATETIME2     NOT NULL CONSTRAINT DF_SchemaMigrations_AppliedAt DEFAULT (SYSDATETIME())
    );
  `);
}

async function applyMigrations(pool) {
  await ensureMigrationsTable(pool);
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    return { applied: [], skipped: [] };
  }

  const appliedResult = await pool.request().query('SELECT Version FROM dbo.SchemaMigrations');
  const appliedSet = new Set(appliedResult.recordset.map((r) => r.Version));

  const files = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const applied = [];
  const skipped = [];

  for (const file of files) {
    if (appliedSet.has(file)) {
      skipped.push(file);
      continue;
    }
    const content = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    const batches = content.split(/^\s*GO\s*$/im).map((b) => b.trim()).filter(Boolean);
    await withTransaction(pool, async (tx) => {
      for (const batch of batches) {
        await new sql.Request(tx).query(batch);
      }
      await new sql.Request(tx)
        .input('version', sql.NVarChar(120), file)
        .query('INSERT INTO dbo.SchemaMigrations (Version) VALUES (@version)');
    });
    applied.push(file);
  }

  return { applied, skipped };
}

async function main() {
  const pool = await new sql.ConnectionPool(config).connect();
  try {
    const { applied, skipped } = await applyMigrations(pool);
    if (applied.length) console.log(`Migraciones aplicadas: ${applied.join(', ')}`);
    else console.log(`Sin migraciones pendientes (${skipped.length} ya aplicadas).`);
  } finally {
    await pool.close();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error('Error aplicando migraciones:', err.message || err);
    process.exit(1);
  });
}

module.exports = { applyMigrations };
