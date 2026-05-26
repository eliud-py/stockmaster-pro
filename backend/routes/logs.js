const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');

router.get('/', async (req, res) => {
    try {
        const pool = getPool();
        res.json((await pool.request().query('SELECT TOP 100 * FROM Logs ORDER BY date DESC')).recordset);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.post('/', async (req, res) => {
    try {
        const pool = getPool();
        const { date, user, role, store, action, detail } = req.body;
        const result = await pool.request()
            .input('date', sql.DateTime, date).input('user', sql.NVarChar, user || '')
            .input('role', sql.NVarChar, role || '').input('store', sql.NVarChar, store || '')
            .input('action', sql.NVarChar, action).input('detail', sql.NVarChar, detail || '')
            .query('INSERT INTO Logs (date,[user],role,store,action,detail) OUTPUT INSERTED.* VALUES (@date,@user,@role,@store,@action,@detail)');
        res.json(result.recordset[0]);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
