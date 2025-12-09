const express = require('express');
const router = express.Router();
const controller = require('../controllers/auth.controller');

/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Iniciar sesión administrativa
 *     tags: [Seguridad]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [username, password]
 *             properties:
 *               username: { type: string }
 *               password: { type: string }
 *     responses:
 *       200:
 *         description: JWT generado
 *       401:
 *         description: Credenciales inválidas
 */
router.post('/login', controller.login);

module.exports = router;