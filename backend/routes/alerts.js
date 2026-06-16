const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');
const { verifyToken, requireRole } = require('../middleware/auth');

router.get('/', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const result = await pool.request().query('SELECT TOP 50 * FROM Alerts ORDER BY createdAt DESC');
        res.json(result.recordset);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.post('/', verifyToken, async (req, res) => {
    try {
        const pool = getPool();
        const { title, message, fromUser, fromRole, storeId, productId } = req.body;
        const result = await pool.request()
            .input('title', sql.NVarChar, title)
            .input('message', sql.NVarChar, message)
            .input('fromUser', sql.NVarChar, fromUser || '')
            .input('fromRole', sql.NVarChar, fromRole || '')
            .input('storeId', sql.Int, storeId || null)
            .input('productId', sql.Int, productId || null)
            .query('INSERT INTO Alerts (title, message, fromUser, fromRole, storeId, productId, isRead, createdAt) OUTPUT INSERTED.* VALUES (@title, @message, @fromUser, @fromRole, @storeId, @productId, 0, GETDATE())');
        res.json(result.recordset[0]);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.put('/:id/read', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        await pool.request().input('id', sql.Int, req.params.id).query('UPDATE Alerts SET isRead = 1 WHERE id = @id');
        res.json({ message: 'OK' });
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

module.exports = router;