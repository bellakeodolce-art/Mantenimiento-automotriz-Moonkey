require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const { sql, config, buildConfig } = require('../src/db');
const { applyMigrations } = require('./migrate');

const dbName = config.database;

async function main() {
  if (!/^[A-Za-z0-9_]+$/.test(dbName)) {
    throw new Error(`Nombre de base de datos no válido: ${dbName}`);
  }

  console.log(`Servidor: ${config.server} | Base de datos: ${dbName}`);

  const masterPool = await new sql.ConnectionPool(buildConfig({ database: 'master' })).connect();
  try {
    const check = await masterPool.request().input('db', sql.NVarChar(128), dbName).query('SELECT DB_ID(@db) AS id');
    if (!check.recordset[0].id) {
      await masterPool.request().query(`CREATE DATABASE [${dbName}]`);
      console.log(`Base de datos [${dbName}] creada.`);
    } else {
      console.log(`La base de datos [${dbName}] ya existe.`);
    }
  } finally {
    await masterPool.close();
  }

  const pool = await new sql.ConnectionPool(config).connect();
  try {
    const schemaPath = path.join(__dirname, '..', 'sql', 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');
    const batches = schema.split(/^\s*GO\s*$/im).map((b) => b.trim()).filter(Boolean);
    for (const batch of batches) {
      await pool.request().query(batch);
    }
    console.log(`Esquema aplicado correctamente (${batches.length} lotes).`);
    const { applied } = await applyMigrations(pool);
    if (applied.length) console.log(`Migraciones aplicadas: ${applied.join(', ')}`);
  } finally {
    await pool.close();
  }
}

main().catch((err) => {
  console.error('Error inicializando la base de datos:', err.message || err);
  process.exit(1);
});
