const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');
const { verifyToken, requireRole } = require('../middleware/auth');

router.get('/', verifyToken, async (req, res) => {
    try {
        const pool = getPool();
        res.json((await pool.request().query('SELECT * FROM Suppliers ORDER BY id')).recordset);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.post('/', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { name, contact, phone, email, nit, rating } = req.body;
        if (!name) return res.status(400).json({ message: 'Nombre requerido' });
        const result = await pool.request()
            .input('name', sql.NVarChar, name).input('contact', sql.NVarChar, contact || '')
            .input('phone', sql.NVarChar, phone || '').input('email', sql.NVarChar, email || '')
            .input('nit', sql.NVarChar, nit || '').input('rating', sql.Int, rating || 3)
            .query('INSERT INTO Suppliers (name,contact,phone,email,nit,rating) OUTPUT INSERTED.* VALUES (@name,@contact,@phone,@email,@nit,@rating)');
        res.json(result.recordset[0]);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.put('/:id', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { name, contact, phone, email, nit } = req.body;
        const result = await pool.request()
            .input('id', sql.Int, req.params.id).input('name', sql.NVarChar, name)
            .input('contact', sql.NVarChar, contact).input('phone', sql.NVarChar, phone)
            .input('email', sql.NVarChar, email).input('nit', sql.NVarChar, nit)
            .query('UPDATE Suppliers SET name=@name,contact=@contact,phone=@phone,email=@email,nit=@nit OUTPUT INSERTED.* WHERE id=@id');
        res.json(result.recordset[0]);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.delete('/:id', verifyToken, requireRole('admin'), async (req, res) => {
    try {
        const pool = getPool();
        await pool.request().input('id', sql.Int, req.params.id).query('DELETE FROM Suppliers WHERE id=@id');
        res.json({ message: 'Eliminado' });
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

module.exports = router;