const express = require('express');
const router = express.Router();
const sql = require('mssql');
const { getPool } = require('../config/database');
const { verifyToken, requireRole } = require('../middleware/auth');

router.get('/', verifyToken, async (req, res) => {
    try {
        const pool = getPool();
        const result = await pool.request().query('SELECT id, name, category, unit, price, minStock, sku, active, image FROM Products WHERE active = 1 ORDER BY id');
        res.json(result.recordset);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.post('/', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { name, category, unit, price, minStock, sku, image } = req.body;
        if (!name || !price) return res.status(400).json({ message: 'Nombre y precio requeridos' });
        if (image && !image.startsWith('data:image/')) return res.status(400).json({ message: 'Formato de imagen invalido' });
        if (image && image.length > 500000) return res.status(400).json({ message: 'Imagen demasiado grande' });
        const result = await pool.request()
            .input('name', sql.NVarChar, name).input('category', sql.NVarChar, category)
            .input('unit', sql.NVarChar, unit).input('price', sql.Decimal(18,2), price)
            .input('minStock', sql.Int, minStock || 5).input('sku', sql.NVarChar, sku || 'AUTO')
            .input('image', sql.NVarChar(sql.MAX), image || null)
            .query('INSERT INTO Products (name,category,unit,price,minStock,sku,active,image) OUTPUT INSERTED.* VALUES (@name,@category,@unit,@price,@minStock,@sku,1,@image)');
        res.json(result.recordset[0]);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.put('/:id', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { name, category, unit, price, minStock, image } = req.body;
        if (image && !image.startsWith('data:image/')) return res.status(400).json({ message: 'Formato de imagen invalido' });
        if (image && image.length > 500000) return res.status(400).json({ message: 'Imagen demasiado grande' });
        const result = await pool.request()
            .input('id', sql.Int, req.params.id).input('name', sql.NVarChar, name)
            .input('category', sql.NVarChar, category).input('unit', sql.NVarChar, unit)
            .input('price', sql.Decimal(18,2), price).input('minStock', sql.Int, minStock)
            .input('image', sql.NVarChar(sql.MAX), image || null)
            .query('UPDATE Products SET name=@name,category=@category,unit=@unit,price=@price,minStock=@minStock,image=@image OUTPUT INSERTED.* WHERE id=@id');
        res.json(result.recordset[0]);
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

router.delete('/:id', verifyToken, requireRole('admin'), async (req, res) => {
    try {
        const pool = getPool();
        await pool.request().input('id', sql.Int, req.params.id).query('UPDATE Products SET active=0 WHERE id=@id');
        res.json({ message: 'Eliminado' });
    } catch (err) { console.error('[ERROR]', err); res.status(500).json({ message: 'Error interno del servidor' }); }
});

module.exports = router;