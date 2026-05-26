const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');

// POST /api/auth/login
router.post('/login', async (req, res) => {
    try {
        const pool = getPool();
        const { email, password } = req.body;
        const result = await pool.request()
            .input('email', sql.NVarChar, email)
            .input('password', sql.NVarChar, password)
            .query('SELECT * FROM Users WHERE email = @email AND password = @password AND active = 1');
        if (result.recordset.length > 0) {
            const user = result.recordset[0];
            await pool.request().input('id', sql.Int, user.id)
                .query('UPDATE Users SET lastLogin = GETDATE() WHERE id = @id');
            res.json({ user });
        } else {
            res.status(401).json({ message: 'Credenciales incorrectas' });
        }
    } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
