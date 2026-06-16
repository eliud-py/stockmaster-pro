const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');
const { verifyToken, requireRole } = require('../middleware/auth');

router.get('/', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { storeId, userId } = req.query;
        const request = pool.request();
        let query = 'SELECT * FROM Sales WHERE 1=1';
        if (storeId) { query += ' AND storeId = @storeId'; request.input('storeId', sql.Int, storeId); }
        if (userId)  { query += ' AND userId = @userId';   request.input('userId',  sql.Int, userId);  }
        query += ' ORDER BY date DESC, id DESC';
        res.json((await request.query(query)).recordset);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.post('/', verifyToken, requireRole('admin', 'store_admin', 'seller'), async (req, res) => {
    try {
        const pool = getPool();
        const { productId, qty, client, storeId } = req.body;

        if (!productId || !qty || !storeId) return res.status(400).json({ message: 'Faltan campos requeridos' });
        if (qty <= 0) return res.status(400).json({ message: 'Cantidad debe ser mayor a 0' });

        // El seller solo puede vender en su propia tienda
        if (req.user.role === 'seller' && req.user.storeId !== storeId) {
            return res.status(403).json({ message: 'No puedes registrar ventas en una tienda que no es la tuya.' });
        }

        // Precio y nombre del producto se leen SIEMPRE de la BD (no del body)
        const prod = await pool.request().input('id', sql.Int, productId)
            .query('SELECT name, price FROM Products WHERE id=@id AND active = 1');
        if (!prod.recordset[0]) return res.status(404).json({ message: 'Producto no encontrado' });
        const { name: productName, price } = prod.recordset[0];

        const stockCheck = await pool.request()
            .input('storeId', sql.Int, storeId).input('productId', sql.Int, productId)
            .query('SELECT quantity FROM Stock WHERE storeId=@storeId AND productId=@productId');
        const currentQty = stockCheck.recordset[0]?.quantity || 0;
        if (currentQty < qty) return res.status(400).json({ message: `Stock insuficiente: solo hay ${currentQty}` });

        const total = qty * price;
        const date = new Date().toISOString().split('T')[0];

        // userId y userName se leen SIEMPRE del token JWT (no del body)
        const userId = req.user.id;
        const userName = req.user.name;

        const result = await pool.request()
            .input('date', sql.Date, date).input('productId', sql.Int, productId)
            .input('product', sql.NVarChar, productName).input('qty', sql.Int, qty)
            .input('price', sql.Decimal(18,2), price).input('total', sql.Decimal(18,2), total)
            .input('client', sql.NVarChar, client || 'Cliente General').input('userId', sql.Int, userId)
            .input('user', sql.NVarChar, userName).input('storeId', sql.Int, storeId)
            .query('INSERT INTO Sales (date,productId,product,qty,price,total,client,userId,[user],storeId) OUTPUT INSERTED.* VALUES (@date,@productId,@product,@qty,@price,@total,@client,@userId,@user,@storeId)');

        await pool.request()
            .input('storeId', sql.Int, storeId).input('productId', sql.Int, productId).input('qty', sql.Int, qty)
            .query('UPDATE Stock SET quantity = quantity - @qty WHERE storeId=@storeId AND productId=@productId');

        res.json(result.recordset[0]);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

module.exports = router;