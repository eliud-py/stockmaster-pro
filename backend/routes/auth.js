const express = require('express');
const router = express.Router();
const sql = require('mssql');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { getPool } = require('../config/database');
const { sendToken, verifyToken } = require('../middleware/auth');

const loginLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: { message: 'Demasiados intentos. Espera 15 minutos.' },
    standardHeaders: true,
    legacyHeaders: false
});
router.post('/login', async (req, res) => {
    try {
        const pool = getPool();
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ message: 'Email y contrasena son requeridos' });
        }

        const result = await pool.request()
            .input('email', sql.NVarChar, email)
            .query('SELECT id, name, email, password, role, storeId, active, photo FROM Users WHERE email = @email AND active = 1');

        if (result.recordset.length === 0) {
            return res.status(401).json({ message: 'Credenciales incorrectas' });
        }

        const user = result.recordset[0];

        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ message: 'Credenciales incorrectas' });
        }

        await pool.request().input('id', sql.Int, user.id)
            .query('UPDATE Users SET lastLogin = GETDATE() WHERE id = @id');

        // Genera el token y lo guarda en cookie HttpOnly (ya no va en el body)
        sendToken(res, user);

        const { password: _, ...userSafe } = user;
        res.json({ user: userSafe });

    } catch (err) {
        console.error('[ERROR LOGIN]', err);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
});

// LOGOUT — invalida el token actual agregándolo a la blacklist
router.post('/logout', verifyToken, async (req, res) => {
    try {
        const pool = getPool();
        const decoded = req.user;
        const expiresAt = new Date(decoded.exp * 1000);

        await pool.request()
            .input('jti', sql.NVarChar, decoded.jti)
            .input('expiresAt', sql.DateTime, expiresAt)
            .query('INSERT INTO JwtBlacklist (jti, expiresAt) VALUES (@jti, @expiresAt)');

        res.clearCookie('smp_token');
        res.json({ message: 'Sesion cerrada correctamente' });
    } catch (err) {
        console.error('[ERROR LOGOUT]', err);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
});

module.exports = router;