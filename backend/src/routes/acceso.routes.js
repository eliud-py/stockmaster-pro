const express = require('express');
const router = express.Router();
const { obtenerSaludo } = require('../controllers/acceso.controller');

router.get('/saludo', obtenerSaludo);

module.exports = router;