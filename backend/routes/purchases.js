const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');
const { verifyToken, requireRole } = require('../middleware/auth');

router.get('/', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { storeId } = req.query;
        const request = pool.request();
        let query = 'SELECT * FROM Purchases WHERE 1=1';
        if (storeId) { query += ' AND storeId = @storeId'; request.input('storeId', sql.Int, storeId); }
        query += ' ORDER BY date DESC, id DESC';
        res.json((await request.query(query)).recordset);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.post('/', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { supplierId, productId, storeId, qty, price, userId, userName } = req.body;
        if (!supplierId || !productId || !storeId || !qty || !price) return res.status(400).json({ message: 'Faltan campos requeridos' });
        if (qty <= 0) return res.status(400).json({ message: 'Cantidad debe ser mayor a 0' });
        const total = qty * price;
        const date = new Date().toISOString().split('T')[0];
        const supp = await pool.request().input('id', sql.Int, supplierId).query('SELECT name FROM Suppliers WHERE id=@id');
        const prod = await pool.request().input('id', sql.Int, productId).query('SELECT name FROM Products WHERE id=@id');
        const result = await pool.request()
            .input('date', sql.Date, date).input('supplierId', sql.Int, supplierId)
            .input('supplier', sql.NVarChar, supp.recordset[0]?.name || '')
            .input('productId', sql.Int, productId)
            .input('product', sql.NVarChar, prod.recordset[0]?.name || '')
            .input('qty', sql.Int, qty).input('price', sql.Decimal(18,2), price)
            .input('total', sql.Decimal(18,2), total).input('userId', sql.Int, userId)
            .input('user', sql.NVarChar, userName).input('storeId', sql.Int, storeId)
            .query('INSERT INTO Purchases (date,supplierId,supplier,productId,product,qty,price,total,userId,[user],storeId) OUTPUT INSERTED.* VALUES (@date,@supplierId,@supplier,@productId,@product,@qty,@price,@total,@userId,@user,@storeId)');
        const stockExist = await pool.request()
            .input('storeId', sql.Int, storeId).input('productId', sql.Int, productId)
            .query('SELECT * FROM Stock WHERE storeId=@storeId AND productId=@productId');
        if (stockExist.recordset.length > 0) {
            await pool.request().input('storeId', sql.Int, storeId).input('productId', sql.Int, productId).input('qty', sql.Int, qty)
                .query('UPDATE Stock SET quantity = quantity + @qty WHERE storeId=@storeId AND productId=@productId');
        } else {
            await pool.request().input('storeId', sql.Int, storeId).input('productId', sql.Int, productId).input('qty', sql.Int, qty)
                .query('INSERT INTO Stock (storeId, productId, quantity) VALUES (@storeId, @productId, @qty)');
        }
        res.json(result.recordset[0]);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

module.exports = router;