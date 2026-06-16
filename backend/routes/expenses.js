const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');
const { verifyToken, requireRole } = require('../middleware/auth');

router.get('/', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { storeId } = req.query;
        const request = pool.request();
        let query = 'SELECT * FROM Expenses WHERE 1=1';
        if (storeId) { query += ' AND storeId = @storeId'; request.input('storeId', sql.Int, storeId); }
        query += ' ORDER BY date DESC';
        res.json((await request.query(query)).recordset);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.post('/', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { type, description, amount, storeId, userId, userName } = req.body;
        if (!type || !description || !amount) return res.status(400).json({ message: 'Tipo, descripcion y monto requeridos' });
        if (amount <= 0) return res.status(400).json({ message: 'Monto debe ser mayor a 0' });
        const date = new Date().toISOString().split('T')[0];
        const result = await pool.request()
            .input('date', sql.Date, date).input('type', sql.NVarChar, type)
            .input('description', sql.NVarChar, description).input('amount', sql.Decimal(18,2), amount)
            .input('storeId', sql.Int, storeId).input('userId', sql.Int, userId)
            .input('user', sql.NVarChar, userName)
            .query('INSERT INTO Expenses (date,type,description,amount,storeId,userId,[user]) OUTPUT INSERTED.* VALUES (@date,@type,@description,@amount,@storeId,@userId,@user)');
        res.json(result.recordset[0]);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

module.exports = router;