const { getPool } = require('../../config/database');
const sql = require('mssql');

const obtenerSaludo = async (req, res) => {
    try {
        const { llave } = req.query;

        if (!llave) {
            return res.status(401).json({
                estado: "error",
                mensaje: "Acceso denegado. Se requiere llave de autorizacion."
            });
        }

        const pool = getPool();
        const usuario = await pool.request()
            .input('llave', sql.NVarChar, llave)
            .query('SELECT * FROM Users WHERE email = @llave AND active = 1');

        if (usuario.recordset.length === 0) {
            return res.status(401).json({
                estado: "error",
                mensaje: "Credenciales invalidas."
            });
        }

        return res.status(200).json({
            estado: "exito",
            data: {
                mensaje: `Bienvenido al sistema, ${usuario.recordset[0].name}`,
                timestamp: new Date().toISOString()
            }
        });

    } catch (error) {
        console.error("[ERROR CRITICO]:", error);
        return res.status(500).json({
            estado: "error",
            mensaje: "Fallo interno en el servidor. Contacte al administrador."
        });
    }
};

module.exports = { obtenerSaludo };