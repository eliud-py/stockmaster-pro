const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');
const { verifyToken, requireRole } = require('../middleware/auth');

router.get('/', verifyToken, async (req, res) => {
    try {
        const pool = getPool();
        res.json((await pool.request().query('SELECT * FROM Categories ORDER BY id')).recordset);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.post('/', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { name, icon } = req.body;
        if (!name) return res.status(400).json({ message: 'Nombre requerido' });
        const result = await pool.request()
            .input('name', sql.NVarChar, name).input('icon', sql.NVarChar, icon || 'caja')
            .query('INSERT INTO Categories (name, icon) OUTPUT INSERTED.* VALUES (@name, @icon)');
        res.json(result.recordset[0]);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.put('/:id', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const result = await pool.request()
            .input('id', sql.Int, req.params.id).input('name', sql.NVarChar, req.body.name)
            .query('UPDATE Categories SET name = @name OUTPUT INSERTED.* WHERE id = @id');
        res.json(result.recordset[0]);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.delete('/:id', verifyToken, requireRole('admin'), async (req, res) => {
    try {
        const pool = getPool();
        await pool.request().input('id', sql.Int, req.params.id).query('DELETE FROM Categories WHERE id = @id');
        res.json({ message: 'Eliminado' });
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

module.exports = router;