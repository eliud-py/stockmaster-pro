const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');

router.get('/', async (req, res) => {
    try {
        const pool = getPool();
        const result = await pool.request().query('SELECT id, name, category, unit, price, minStock, sku, active, image FROM Products WHERE active = 1 ORDER BY id');
        res.json(result.recordset);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.post('/', async (req, res) => {
    try {
        const pool = getPool();
        const { name, category, unit, price, minStock, sku, image } = req.body;
        const result = await pool.request()
            .input('name', sql.NVarChar, name).input('category', sql.NVarChar, category)
            .input('unit', sql.NVarChar, unit).input('price', sql.Decimal(18,2), price)
            .input('minStock', sql.Int, minStock || 5).input('sku', sql.NVarChar, sku || 'AUTO')
            .input('image', sql.NVarChar(sql.MAX), image || null)
            .query('INSERT INTO Products (name,category,unit,price,minStock,sku,active,image) OUTPUT INSERTED.* VALUES (@name,@category,@unit,@price,@minStock,@sku,1,@image)');
        res.json(result.recordset[0]);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.put('/:id', async (req, res) => {
    try {
        const pool = getPool();
        const { name, category, unit, price, minStock, image } = req.body;
        const result = await pool.request()
            .input('id', sql.Int, req.params.id).input('name', sql.NVarChar, name)
            .input('category', sql.NVarChar, category).input('unit', sql.NVarChar, unit)
            .input('price', sql.Decimal(18,2), price).input('minStock', sql.Int, minStock)
            .input('image', sql.NVarChar(sql.MAX), image || null)
            .query('UPDATE Products SET name=@name,category=@category,unit=@unit,price=@price,minStock=@minStock,image=@image OUTPUT INSERTED.* WHERE id=@id');
        res.json(result.recordset[0]);
    } catch (err) { res.status(500).json({ message: err.message }); }
});

router.delete('/:id', async (req, res) => {
    try {
        const pool = getPool();
        await pool.request().input('id', sql.Int, req.params.id).query('UPDATE Products SET active=0 WHERE id=@id');
        res.json({ message: 'Eliminado' });
    } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
