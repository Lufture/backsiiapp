const express = require('express');
const router = express.Router();
const controller = require('../controllers/prediction.controller');

/**
 * @swagger
 * components:
 *   schemas:
 *     Plan:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *           description: ID interno del plan
 *         clave_plan:
 *           type: string
 *           description: Clave oficial (Ej. ISIC-2010-224)
 *         nombre_plan:
 *           type: string
 *           description: Nombre de la carrera
 *       example:
 *         id: 1
 *         clave_plan: "ISIC-2010-224"
 *         nombre_plan: "Ingeniería en Sistemas Computacionales"
 *
 *     MateriaPrediccion:
 *       type: object
 *       properties:
 *         clave:
 *           type: string
 *         nombre:
 *           type: string
 *         semestre:
 *           type: integer
 *         demanda:
 *           type: integer
 *           description: Cantidad de alumnos que solicitan la materia
 *         capacidad:
 *           type: integer
 *           description: Capacidad promedio del salón
 *         grupos:
 *           type: integer
 *           description: Cantidad de grupos sugeridos a abrir
 *
 *     CuelloBotella:
 *       type: object
 *       properties:
 *         clave:
 *           type: string
 *         nombre:
 *           type: string
 *         alumnos_bloqueados:
 *           type: integer
 *           description: Cantidad de alumnos que no pueden avanzar por esta materia
 */

/**
 * @swagger
 * tags:
 *   name: Académico
 *   description: Endpoints para gestión de planes y predicciones
 */

/**
 * @swagger
 * /api/planes:
 *   get:
 *     summary: Obtiene el catálogo de Planes de Estudio
 *     tags: [Académico]
 *     responses:
 *       200:
 *         description: Lista de planes disponibles
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Plan'
 *       500:
 *         description: Error del servidor
 */
router.get('/planes', controller.getPlanes);

/**
 * @swagger
 * /api/prediccion:
 *   post:
 *     summary: Calcula la demanda global de grupos para un plan
 *     description: Analiza el historial de todos los alumnos activos y sugiere cuántos grupos abrir por materia. También detecta cuellos de botella.
 *     tags: [Académico]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - plan_id
 *             properties:
 *               plan_id:
 *                 type: integer
 *                 description: ID del plan de estudios a analizar
 *                 example: 1
 *     responses:
 *       200:
 *         description: Reporte completo de predicción
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 prediccion:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/MateriaPrediccion'
 *                 analisis_botellas:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/CuelloBotella'
 *                 info_alumno:
 *                   type: object
 *                   nullable: true
 *       400:
 *         description: Faltan datos (plan_id)
 *       500:
 *         description: Error en el cálculo
 */
router.post('/prediccion', controller.calcularPrediccionGeneral);

/**
 * @swagger
 * /api/alumno:
 *   post:
 *     summary: Consulta la carga académica sugerida para un alumno específico
 *     description: Devuelve las materias que un alumno debería inscribir basado en su historial y prerrequisitos.
 *     tags: [Académico]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - plan_id
 *               - numero_control
 *             properties:
 *               plan_id:
 *                 type: integer
 *                 example: 1
 *               numero_control:
 *                 type: string
 *                 description: Matrícula del alumno
 *                 example: "2400123"
 *     responses:
 *       200:
 *         description: Información del alumno y sus materias sugeridas
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 alumno:
 *                   type: object
 *                   properties:
 *                     nombre:
 *                       type: string
 *                     semestre:
 *                       type: integer
 *                     plan:
 *                       type: string
 *                 materias_sugeridas:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/MateriaPrediccion'
 *       404:
 *         description: Alumno no encontrado
 *       500:
 *         description: Error del servidor
 */
router.post('/alumno', controller.calcularPrediccionAlumno);

module.exports = router;