const db = require('../config/db');

class SchoolRepository {
    async getPlanes() {
        const res = await db.query('SELECT * FROM planes ORDER BY nombre_plan');
        return res.rows;
    }

    async getMateriasByPlan(planId) {
        const res = await db.query(
            'SELECT clave_materia, nombre_materia, semestre_materia, requisitos FROM materias WHERE plan_id = $1',
            [planId]
        );
        return res.rows;
    }

    async getAlumnosActivos(planId, alumnoId = null) {
        let query = "SELECT numero_control, semestre_actual, nombre_plan FROM alumnos JOIN planes ON alumnos.plan_id = planes.id WHERE plan_id = $1 AND estatus = 'Vigente Reingreso'";
        const params = [planId];

        if (alumnoId) {
            query += " AND numero_control = $2";
            params.push(alumnoId);
        }

        const res = await db.query(query, params);
        return res.rows;
    }

    async getHistorial(planId) {
        const res = await db.query(
            `SELECT h.numero_control, h.clave_materia, h.aprobada
             FROM historial h
             JOIN alumnos a ON h.numero_control = a.numero_control
             WHERE a.plan_id = $1`,
            [planId]
        );
        return res.rows;
    }

    async getCapacidades() {
        // CORRECCIÓN:
        // 1. Usamos 'capacidad_teorica' que es el nombre nuevo en la BD.
        // 2. Usamos AVG() y GROUP BY porque ahora hay varios registros históricos por materia.
        const res = await db.query(`
            SELECT
                clave_materia,
                CAST(AVG(capacidad_teorica) AS INTEGER) as capacidad_promedio
            FROM grupos_historicos
            GROUP BY clave_materia
        `);

        const caps = {};
        res.rows.forEach(r => {
            // Mapeamos para que el servicio lo lea rápido
            caps[r.clave_materia] = r.capacidad_promedio;
        });

        return caps;
    }
     async getTendenciaHistorica(planId) {
        // Obtenemos el promedio de inscritos por materia en los periodos pasados
        // Filtramos por el plan para no mezclar datos si la materia se comparte
        const res = await db.query(`
            SELECT
                gh.clave_materia,
                CAST(AVG(gh.inscritos) AS INTEGER) as promedio_historico,
                MAX(gh.inscritos) as maximo_historico
            FROM grupos_historicos gh
            JOIN materias m ON gh.clave_materia = m.clave_materia
            WHERE m.plan_id = $1
            GROUP BY gh.clave_materia
        `, [planId]);

        const tendencias = {};
        res.rows.forEach(r => {
            tendencias[r.clave_materia] = {
                promedio: r.promedio_historico || 0,
                maximo: r.maximo_historico || 0
            };
        });
        return tendencias;
    }
}

module.exports = new SchoolRepository();