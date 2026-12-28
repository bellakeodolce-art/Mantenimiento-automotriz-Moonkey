require('dotenv').config({ quiet: true });
const sql = require('mssql/msnodesqlv8');

const config = {
  server: process.env.DB_SERVER || 'localhost\\SQLEXPRESS',
  database: process.env.DB_DATABASE || 'MantenimientoAutomotriz',
  driver: process.env.DB_DRIVER || 'ODBC Driver 18 for SQL Server',
  options: {
    trustedConnection: true,
    trustServerCertificate: true,
    encrypt: false,
    enableArithAbort: true,
  },
  pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
};

function buildConfig(overrides = {}) {
  return {
    ...config,
    ...overrides,
    options: { ...config.options, ...(overrides.options || {}) },
  };
}

let poolPromise = null;

function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(config)
      .connect()
      .catch((err) => {
        poolPromise = null;
        throw err;
      });
  }
  return poolPromise;
}

module.exports = { sql, config, buildConfig, getPool };
