const express = require('express');
const router = express.Router();
const sql = require('mssql');
const bcrypt = require('bcrypt');
const { getPool } = require('../config/database');
const { verifyToken, requireRole } = require('../middleware/auth');

const SAFE_SELECT = 'SELECT id, name, email, role, storeId, active, lastLogin, photo FROM Users';

router.get('/', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        res.json((await pool.request().query(`${SAFE_SELECT} ORDER BY id`)).recordset);
    } catch (err) {
        console.error('[ERROR]', err);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
});

router.post('/', verifyToken, requireRole('admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { name, email, password, role, storeId } = req.body;
        if (!name || !email || !password) return res.status(400).json({ message: 'Campos requeridos: name, email, password' });
        const hashedPassword = await bcrypt.hash(password, 10);
        const result = await pool.request()
            .input('name', sql.NVarChar, name)
            .input('email', sql.NVarChar, email)
            .input('password', sql.NVarChar, hashedPassword)
            .input('role', sql.NVarChar, role)
            .input('storeId', sql.Int, storeId || null)
            .query('INSERT INTO Users (name,email,password,role,storeId,active) OUTPUT INSERTED.id,INSERTED.name,INSERTED.email,INSERTED.role,INSERTED.storeId,INSERTED.active VALUES (@name,@email,@password,@role,@storeId,1)');
        res.json(result.recordset[0]);
    } catch (err) {
        console.error('[ERROR]', err);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
});

router.put('/:id', verifyToken, requireRole('admin', 'store_admin'), async (req, res) => {
    try {
        const pool = getPool();
        const { name, email, role, storeId } = req.body;
        const result = await pool.request()
            .input('id', sql.Int, req.params.id)
            .input('name', sql.NVarChar, name)
            .input('email', sql.NVarChar, email)
            .input('role', sql.NVarChar, role)
            .input('storeId', sql.Int, storeId || null)
            .query('UPDATE Users SET name=@name,email=@email,role=@role,storeId=@storeId OUTPUT INSERTED.id,INSERTED.name,INSERTED.email,INSERTED.role,INSERTED.storeId,INSERTED.active WHERE id=@id');
        res.json(result.recordset[0]);
    } catch (err) {
        console.error('[ERROR]', err);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
});

router.put('/:id/photo', verifyToken, async (req, res) => {
    try {
        const pool = getPool();
        const { photo } = req.body;
        const targetId = parseInt(req.params.id);
        if (req.user.id !== targetId && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Solo puedes cambiar tu propia foto' });
        }
        if (photo && !photo.startsWith('data:image/')) {
            return res.status(400).json({ message: 'Formato de imagen invalido' });
        }
        if (photo && photo.length > 500000) {
            return res.status(400).json({ message: 'Imagen demasiado grande' });
        }
        await pool.request()
            .input('id', sql.Int, targetId)
            .input('photo', sql.NVarChar(sql.MAX), photo)
            .query('UPDATE Users SET photo = @photo WHERE id = @id');
        res.json({ message: 'Foto actualizada' });
    } catch (err) {
        console.error('[ERROR]', err);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
});

router.delete('/:id', verifyToken, requireRole('admin'), async (req, res) => {
    try {
        const pool = getPool();
        if (parseInt(req.params.id) === req.user.id) {
            return res.status(400).json({ message: 'No puedes eliminar tu propia cuenta' });
        }
        await pool.request().input('id', sql.Int, req.params.id).query('DELETE FROM Users WHERE id=@id');
        res.json({ message: 'Eliminado' });
    } catch (err) {
        console.error('[ERROR]', err);
        res.status(500).json({ message: 'Error interno del servidor' });
    }
});

module.exports = router;