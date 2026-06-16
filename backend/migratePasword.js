require('dotenv').config();
const sql = require('mssql');
const bcrypt = require('bcrypt');
const { connectDB, getPool } = require('./config/database');

async function migratePasswords() {
    await connectDB();
    const pool = getPool();
    const users = await pool.request().query('SELECT id, name, email, password FROM Users');
    console.log(`Migrando ${users.recordset.length} usuarios...`);
    for (const user of users.recordset) {
        if (user.password && !user.password.startsWith('$2b$')) {
            const hash = await bcrypt.hash(user.password, 10);
            await pool.request()
                .input('id', sql.Int, user.id)
                .input('hash', sql.NVarChar, hash)
                .query('UPDATE Users SET password = @hash WHERE id = @id');
            console.log(`OK - ${user.name} (${user.email})`);
        } else {
            console.log(`SKIP - ${user.name} (ya hasheado)`);
        }
    }
    console.log('\nMigracion completada.');
    process.exit(0);
}

migratePasswords().catch(err => {
    console.error('Error:', err);
    process.exit(1);
});