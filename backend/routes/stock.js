const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');
const { verifyToken } = require('../middleware/auth');

router.get('/', verifyToken, async (req, res) => {
    try {
        const pool = getPool();
        const { storeId } = req.query;
        const request = pool.request();
        let query = 'SELECT * FROM Stock WHERE 1=1';
        if (storeId) { query += ' AND storeId = @storeId'; request.input('storeId', sql.Int, storeId); }
        res.json((await request.query(query)).recordset);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

module.exports = router;
