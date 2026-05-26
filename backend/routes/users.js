const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');

router.get('/', async (req, res) => {
    try {
        const pool = getPool();
        res.json((await pool.request().query('SELECT id, name, email, password, role, storeId, active, lastLogin, photo FROM Users ORDER BY id')).recordset);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.post('/', async (req, res) => {
    try {
        const pool = getPool();
        const { name, email, password, role, storeId } = req.body;
        const result = await pool.request()
            .input('name', sql.NVarChar, name).input('email', sql.NVarChar, email)
            .input('password', sql.NVarChar, password).input('role', sql.NVarChar, role)
            .input('storeId', sql.Int, storeId || null)
            .query('INSERT INTO Users (name,email,password,role,storeId,active) OUTPUT INSERTED.* VALUES (@name,@email,@password,@role,@storeId,1)');
        res.json(result.recordset[0]);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.put('/:id', async (req, res) => {
    try {
        const pool = getPool();
        const { name, email, role, storeId } = req.body;
        const result = await pool.request()
            .input('id', sql.Int, req.params.id).input('name', sql.NVarChar, name)
            .input('email', sql.NVarChar, email).input('role', sql.NVarChar, role)
            .input('storeId', sql.Int, storeId || null)
            .query('UPDATE Users SET name=@name,email=@email,role=@role,storeId=@storeId OUTPUT INSERTED.* WHERE id=@id');
        res.json(result.recordset[0]);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.put('/:id/photo', async (req, res) => {
    try {
        const pool = getPool();
        const { photo } = req.body;
        await pool.request()
            .input('id', sql.Int, req.params.id)
            .input('photo', sql.NVarChar(sql.MAX), photo)
            .query('UPDATE Users SET photo = @photo WHERE id = @id');
        res.json({ message: 'Foto actualizada' });
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.delete('/:id', async (req, res) => {
    try {
        const pool = getPool();
        await pool.request().input('id', sql.Int, req.params.id).query('DELETE FROM Users WHERE id=@id');
        res.json({ message: 'Eliminado' });
    } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
