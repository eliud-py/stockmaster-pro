const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { getPool } = require('../config/database');
const sql = require('mssql');

// Genera el token y lo guarda en cookie HttpOnly
function sendToken(res, user) {
    const jti = crypto.randomUUID();
    const token = jwt.sign(
        { id: user.id, role: user.role, storeId: user.storeId, name: user.name, jti },
        process.env.JWT_SECRET,
        { expiresIn: '2h' }
    );

    res.cookie('smp_token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 2 * 60 * 60 * 1000
    });

    return { token, jti };
}

async function verifyToken(req, res, next) {
    const token = req.cookies?.smp_token;

    if (!token) {
        return res.status(401).json({ message: 'Acceso denegado. Token requerido.' });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        const pool = getPool();
        const blacklisted = await pool.request()
            .input('jti', sql.NVarChar, decoded.jti)
            .query('SELECT id FROM JwtBlacklist WHERE jti = @jti');

        if (blacklisted.recordset.length > 0) {
            return res.status(401).json({ message: 'Token revocado. Inicia sesion de nuevo.' });
        }

        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ message: 'Token invalido o expirado.' });
    }
}

function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user) return res.status(401).json({ message: 'No autenticado' });
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ message: 'Acceso denegado. No tienes permisos.' });
        }
        next();
    };
}

module.exports = { verifyToken, requireRole, sendToken };