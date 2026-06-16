const { PrismaClient } = require('@prisma/client');
const { PrismaMssql } = require('@prisma/adapter-mssql');
const sql = require('mssql');

async function main() {
    const config = {
        server: 'AGUILA',
        port: 1433,
        database: 'StockPro',
        user: 'stockuser',
        password: 'Stock2024!',
        options: {
            trustServerCertificate: true,
            encrypt: false
        }
    };

    const pool = await sql.connect(config);
    const adapter = new PrismaMssql(pool);
    const prisma = new PrismaClient({ adapter });

    const users = await prisma.Users.findMany();
    console.log('Usuarios encontrados:', users.length);
    users.forEach(u => console.log(' -', u.name, '|', u.email, '|', u.role));

    await prisma.$disconnect();
    await pool.close();
}

main().catch(console.error);