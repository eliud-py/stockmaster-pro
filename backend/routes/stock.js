const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');

router.get('/', async (req, res) => {
    try {
        const pool = getPool();
        const { storeId } = req.query;
        const request = pool.request();
        let query = 'SELECT * FROM Stock WHERE 1=1';
        if (storeId) { query += ' AND storeId = @storeId'; request.input('storeId', sql.Int, storeId); }
        res.json((await request.query(query)).recordset);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
