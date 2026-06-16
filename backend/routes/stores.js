const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');
const { verifyToken, requireRole } = require('../middleware/auth');

router.get('/', verifyToken, async (req, res) => {
    try {
        const pool = getPool();
        res.json((await pool.request().query('SELECT * FROM Stores ORDER BY id')).recordset);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.post('/', verifyToken, requireRole('admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { name, code, address, phone, email } = req.body;
        if (!name || !code) return res.status(400).json({ message: 'Nombre y codigo requeridos' });
        const result = await pool.request()
            .input('name', sql.NVarChar, name).input('code', sql.NVarChar, code)
            .input('address', sql.NVarChar, address || '').input('phone', sql.NVarChar, phone || '')
            .input('email', sql.NVarChar, email || '')
            .query('INSERT INTO Stores (name,code,address,phone,email) OUTPUT INSERTED.* VALUES (@name,@code,@address,@phone,@email)');
        res.json(result.recordset[0]);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.put('/:id', verifyToken, requireRole('admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { name, code, address, phone, email } = req.body;
        const result = await pool.request()
            .input('id', sql.Int, req.params.id).input('name', sql.NVarChar, name)
            .input('code', sql.NVarChar, code).input('address', sql.NVarChar, address)
            .input('phone', sql.NVarChar, phone).input('email', sql.NVarChar, email)
            .query('UPDATE Stores SET name=@name,code=@code,address=@address,phone=@phone,email=@email OUTPUT INSERTED.* WHERE id=@id');
        res.json(result.recordset[0]);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.delete('/:id', verifyToken, requireRole('admin'), async (req, res) => {
    try {
        const pool = getPool();
        await pool.request().input('id', sql.Int, req.params.id).query('DELETE FROM Stores WHERE id=@id');
        res.json({ message: 'Eliminado' });
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

module.exports = router;