// Middleware de autenticacion (para uso futuro con tokens JWT)
function requireAuth(req, res, next) {
    // Por ahora el sistema usa sesion en frontend
    // Aqui se puede agregar validacion de JWT en el futuro
    next();
}

module.exports = { requireAuth };
