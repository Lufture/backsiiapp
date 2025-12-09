const db = require('../config/db'); // Tu conexión existente
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

class AuthController {
    async login(req, res) {
        const { username, password } = req.body;

        try {
            // 1. Buscar usuario en BD
            const result = await db.query('SELECT * FROM usuarios WHERE username = $1', [username]);

            if (result.rows.length === 0) {
                return res.status(401).json({ error: 'Usuario no encontrado' });
            }

            const user = result.rows[0];

            // 2. Comparar contraseña (Hash vs Texto plano)
            const passwordValida = await bcrypt.compare(password, user.password_hash);

            if (!passwordValida) {
                return res.status(401).json({ error: 'Contraseña incorrecta' });
            }

            // 3. Generar Token
            const token = jwt.sign(
                { id: user.id, role: user.rol, name: user.nombre_completo },
                process.env.JWT_SECRET || 'secreto_super_seguro_default',
                { expiresIn: '12h' }
            );

            // 4. Responder (Sin mandar el hash)
            res.json({
                success: true,
                token,
                user: {
                    username: user.username,
                    nombre: user.nombre_completo,
                    rol: user.rol
                }
            });

        } catch (error) {
            console.error(error);
            res.status(500).json({ error: 'Error en el servidor' });
        }
    }
}

module.exports = new AuthController();