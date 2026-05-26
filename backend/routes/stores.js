const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');

router.get('/', async (req, res) => {
    try {
        const pool = getPool();
        res.json((await pool.request().query('SELECT * FROM Stores ORDER BY id')).recordset);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.post('/', async (req, res) => {
    try {
        const pool = getPool();
        const { name, code, address, phone, email } = req.body;
        const result = await pool.request()
            .input('name', sql.NVarChar, name).input('code', sql.NVarChar, code)
            .input('address', sql.NVarChar, address || '').input('phone', sql.NVarChar, phone || '')
            .input('email', sql.NVarChar, email || '')
            .query('INSERT INTO Stores (name,code,address,phone,email) OUTPUT INSERTED.* VALUES (@name,@code,@address,@phone,@email)');
        res.json(result.recordset[0]);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.put('/:id', async (req, res) => {
    try {
        const pool = getPool();
        const { name, code, address, phone, email } = req.body;
        const result = await pool.request()
            .input('id', sql.Int, req.params.id).input('name', sql.NVarChar, name)
            .input('code', sql.NVarChar, code).input('address', sql.NVarChar, address)
            .input('phone', sql.NVarChar, phone).input('email', sql.NVarChar, email)
            .query('UPDATE Stores SET name=@name,code=@code,address=@address,phone=@phone,email=@email OUTPUT INSERTED.* WHERE id=@id');
        res.json(result.recordset[0]);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.delete('/:id', async (req, res) => {
    try {
        const pool = getPool();
        await pool.request().input('id', sql.Int, req.params.id).query('DELETE FROM Stores WHERE id=@id');
        res.json({ message: 'Eliminado' });
    } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
