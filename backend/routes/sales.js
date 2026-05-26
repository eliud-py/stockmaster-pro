const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');

router.get('/', async (req, res) => {
    try {
        const pool = getPool();
        const { storeId, userId } = req.query;
        const request = pool.request();
        let query = 'SELECT * FROM Sales WHERE 1=1';
        if (storeId) { query += ' AND storeId = @storeId'; request.input('storeId', sql.Int, storeId); }
        if (userId)  { query += ' AND userId = @userId';   request.input('userId',  sql.Int, userId);  }
        query += ' ORDER BY date DESC, id DESC';
        res.json((await request.query(query)).recordset);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.post('/', async (req, res) => {
    try {
        const pool = getPool();
        const { productId, qty, client, storeId, userId, userName, price } = req.body;
        const total = qty * price;
        const date = new Date().toISOString().split('T')[0];
        const prod = await pool.request().input('id', sql.Int, productId).query('SELECT name FROM Products WHERE id=@id');
        const productName = prod.recordset[0]?.name || '';
        const stockCheck = await pool.request()
            .input('storeId', sql.Int, storeId).input('productId', sql.Int, productId)
            .query('SELECT quantity FROM Stock WHERE storeId=@storeId AND productId=@productId');
        const currentQty = stockCheck.recordset[0]?.quantity || 0;
        if (currentQty < qty) return res.status(400).json({ message: `Stock insuficiente: solo hay ${currentQty}` });
        const result = await pool.request()
            .input('date', sql.Date, date).input('productId', sql.Int, productId)
            .input('product', sql.NVarChar, productName).input('qty', sql.Int, qty)
            .input('price', sql.Decimal(18,2), price).input('total', sql.Decimal(18,2), total)
            .input('client', sql.NVarChar, client).input('userId', sql.Int, userId)
            .input('user', sql.NVarChar, userName).input('storeId', sql.Int, storeId)
            .query('INSERT INTO Sales (date,productId,product,qty,price,total,client,userId,[user],storeId) OUTPUT INSERTED.* VALUES (@date,@productId,@product,@qty,@price,@total,@client,@userId,@user,@storeId)');
        await pool.request()
            .input('storeId', sql.Int, storeId).input('productId', sql.Int, productId).input('qty', sql.Int, qty)
            .query('UPDATE Stock SET quantity = quantity - @qty WHERE storeId=@storeId AND productId=@productId');
        res.json(result.recordset[0]);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
