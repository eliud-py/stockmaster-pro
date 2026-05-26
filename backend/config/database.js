require('dotenv').config();
const sql = require('mssql');

const serverName   = (process.env.DB_SERVER   || 'localhost').trim();
const databaseName = (process.env.DB_DATABASE || 'StockPro').trim();

const dbConfig = {
    server: serverName,
    database: databaseName,
    port: parseInt(process.env.DB_PORT) || 1433,
    options: {
        encrypt: false,
        trustServerCertificate: true,
        enableArithAbort: true,
        connectTimeout: 30000,
        requestTimeout: 30000
    },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 }
};

if (process.env.DB_USER) {
    dbConfig.user = process.env.DB_USER;
    dbConfig.password = process.env.DB_PASSWORD;
} else {
    dbConfig.options.trustedConnection = true;
}

let pool;

async function connectDB() {
    try {
        console.log('Conectando a SQL Server...');
        console.log('Servidor : ' + serverName);
        console.log('BD       : ' + databaseName);
        pool = await sql.connect(dbConfig);
        const r = await pool.request().query('SELECT DB_NAME() as db_name, GETDATE() as current_dt');
        console.log('Conectado OK - BD: ' + r.recordset[0].db_name);
        return pool;
    } catch (err) {
        console.error('Error conexion: ' + err.message);
        process.exit(1);
    }
}

function getPool() { return pool; }

module.exports = { connectDB, getPool };
