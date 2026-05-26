const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');

router.get('/', async (req, res) => {
    try {
        const pool = getPool();
        res.json((await pool.request().query('SELECT * FROM Categories ORDER BY id')).recordset);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.post('/', async (req, res) => {
    try {
        const pool = getPool();
        const { name, icon } = req.body;
        const result = await pool.request()
            .input('name', sql.NVarChar, name).input('icon', sql.NVarChar, icon || 'caja')
            .query('INSERT INTO Categories (name, icon) OUTPUT INSERTED.* VALUES (@name, @icon)');
        res.json(result.recordset[0]);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.put('/:id', async (req, res) => {
    try {
        const pool = getPool();
        const result = await pool.request()
            .input('id', sql.Int, req.params.id).input('name', sql.NVarChar, req.body.name)
            .query('UPDATE Categories SET name = @name OUTPUT INSERTED.* WHERE id = @id');
        res.json(result.recordset[0]);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.delete('/:id', async (req, res) => {
    try {
        const pool = getPool();
        await pool.request().input('id', sql.Int, req.params.id).query('DELETE FROM Categories WHERE id = @id');
        res.json({ message: 'Eliminado' });
    } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
