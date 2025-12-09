require('dotenv').config( {path: '../.env' });
const { Pool } = require('pg');
const { faker } = require('@faker-js/faker');

const CONFIG = {
    ALUMNOS: 3000,
    SEMESTRES: 9,
    BATCH_SIZE: 1000,
    PERIODO_ACTUAL: '25/2' // Simulamos que estamos en Ago-Dic 2025
};

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// Función para calcular periodos hacia atrás: '25/2' -> '25/1' -> '24/2'...
const getPeriodoAnterior = (periodoActual, semestresAtras) => {
    let [anio, sem] = periodoActual.split('/').map(Number);
    for(let i=0; i<semestresAtras; i++) {
        if (sem === 2) { sem = 1; }
        else { sem = 2; anio--; }
    }
    return `${anio}/${sem}`;
};

const insertarEnLotes = async (client, tabla, columnas, datos) => {
    if (datos.length === 0) return;
    const valuesQuery = [];
    const flatValues = [];
    let paramCounter = 1;
    datos.forEach(fila => {
        const placeholders = [];
        fila.forEach(val => { placeholders.push(`$${paramCounter++}`); flatValues.push(val); });
        valuesQuery.push(`(${placeholders.join(',')})`);
    });
    const query = `INSERT INTO ${tabla} (${columnas.join(',')}) VALUES ${valuesQuery.join(',')}`;
    await client.query(query, flatValues);
};

async function simularEntorno() {
    const client = await pool.connect();
    console.log(`🚀 Generando datos coherentes con Periodo Actual: ${CONFIG.PERIODO_ACTUAL}`);

    try {
        await client.query('BEGIN');
        await client.query('TRUNCATE historial, grupos_historicos, alumnos, materias, planes RESTART IDENTITY CASCADE');

        // 1. PLAN
        const planRes = await client.query("INSERT INTO planes (clave_plan, nombre_plan) VALUES ($1, $2) RETURNING id", ['ISIC-SIM', 'SISTEMAS SIMULADO']);
        const planId = planRes.rows[0].id;

        // 2. MATERIAS (S1-M1, S1-M2...)
        const materiasIds = [];
        for (let s=1; s<=9; s++) {
            for (let m=1; m<=6; m++) {
                const clave = `S${s}-M${m}`;
                // Requisito: Materia del mismo número del semestre anterior
                let req = s > 1 ? JSON.stringify([{ clave_materia: `S${s-1}-M${m}` }]) : '[]';
                await client.query(
                    "INSERT INTO materias (clave_materia, nombre_materia, plan_id, semestre_materia, creditos, requisitos) VALUES ($1, $2, $3, $4, 5, $5)",
                    [clave, `Materia ${s}.${m}`, planId, s, req]
                );
                // Insertamos grupos históricos en periodos anteriores
                for(let p=1; p<=3; p++) {
                    await client.query("INSERT INTO grupos_historicos (clave_materia, clave_periodo, inscritos, capacidad_teorica) VALUES ($1, $2, $3, $4)",
                    [clave, getPeriodoAnterior(CONFIG.PERIODO_ACTUAL, p), Math.floor(Math.random()*15)+30, 40]);
                }
            }
        }

        // 3. ALUMNOS Y KARDEX (Lógica Temporal)
        let batchAlumnos = [];
        let batchHistorial = [];

        for (let i = 0; i < CONFIG.ALUMNOS; i++) {
            const numControl = `25${i.toString().padStart(6, '0')}`;
            const semestreAlumno = Math.floor(Math.random() * 9) + 1; // 1 al 9

            batchAlumnos.push([numControl, planId, semestreAlumno, 'Vigente Reingreso']);

            // Generar historial de semestres pasados
            // Si el alumno está en 3ro, cursó 1ro hace 2 periodos y 2do hace 1 periodo.
            for (let s = 1; s < semestreAlumno; s++) {
                const periodoCursado = getPeriodoAnterior(CONFIG.PERIODO_ACTUAL, semestreAlumno - s);

                for (let m = 1; m <= 6; m++) {
                    const claveMat = `S${s}-M${m}`;
                    const paso = Math.random() > 0.15; // 85% chance de aprobar
                    const calif = paso ? 70 + Math.floor(Math.random()*30) : 50;

                    batchHistorial.push([numControl, claveMat, calif, periodoCursado, paso]);
                }
            }
        }

        // INSERTAR LOTES
        console.log("📤 Insertando Alumnos...");
        for (let i = 0; i < batchAlumnos.length; i += CONFIG.BATCH_SIZE) {
            await insertarEnLotes(client, 'alumnos', ['numero_control', 'plan_id', 'semestre_actual', 'estatus'], batchAlumnos.slice(i, i + CONFIG.BATCH_SIZE));
        }

        console.log("📤 Insertando Historial...");
        const HIST_BATCH = 500;
        for (let i = 0; i < batchHistorial.length; i += HIST_BATCH) {
            await insertarEnLotes(client, 'historial', ['numero_control', 'clave_materia', 'calificacion', 'periodo', 'aprobada'], batchHistorial.slice(i, i + HIST_BATCH));
        }

        await client.query('COMMIT');
        console.log("✅ Simulación completada con lógica temporal correcta.");

    } catch (e) {
        await client.query('ROLLBACK');
        console.error(e);
    } finally {
        pool.end();
    }
}

simularEntorno();