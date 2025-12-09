const jwt = require('jsonwebtoken');

const verifyToken = (req, res, next) => {
    // Aceptamos token en Header 'Authorization' o 'x-access-token'
    const authHeader = req.headers['authorization'] || req.headers['x-access-token'];

    if (!authHeader) {
        return res.status(403).json({ error: 'Acceso denegado: Token requerido' });
    }

    // Formato esperado: "Bearer <token>"
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7, authHeader.length) : authHeader;

    if (!token) return res.status(403).json({ error: 'Formato de token inválido' });

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secreto_super_seguro_default');
        req.user = decoded;
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Sesión expirada o inválida' });
    }
};

module.exports = verifyToken;