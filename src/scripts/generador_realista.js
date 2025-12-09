const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const { Pool } = require('pg');
const { faker } = require('@faker-js/faker');

// --- CONFIGURACIÓN MASIVA ---
const CONFIG = {
    ALUMNOS: 7000,
    TOTAL_PLANES: 20,
    SEMESTRES: 9,
    BATCH_SIZE: 1000, // Procesaremos bloques de 1000 alumnos a la vez
    PERIODO_ACTUAL: '25/2'
};

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 300000,
});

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

    // Optimizacion: Pre-calcular placeholders para no hacer map en cada insert si el tamaño es fijo
    // Pero como es dinámico, lo dejamos así por seguridad
    datos.forEach(fila => {
        const placeholders = [];
        fila.forEach(val => { placeholders.push(`$${paramCounter++}`); flatValues.push(val); });
        valuesQuery.push(`(${placeholders.join(',')})`);
    });

    const query = `INSERT INTO ${tabla} (${columnas.join(',')}) VALUES ${valuesQuery.join(',')}`;
    await client.query(query, flatValues);
};

const NOMBRES_CARRERAS = [
    "Ing. Sistemas", "Ing. Civil", "Ing. Mecatrónica", "Lic. Administración",
    "Ing. Industrial", "Ing. Química", "Arquitectura", "Lic. Gastronomía",
    "Ing. Biomédica", "Ing. Electrónica", "Lic. Turismo", "Ing. Ambiental",
    "Lic. Contaduría", "Ing. Logística", "Ing. Nanotecnología", "Ing. Petrolera",
    "Ing. Agronomía", "Lic. Biología", "Ing. Aeroespacial", "Lic. Derecho"
];

async function generarMultiverso() {
    const client = await pool.connect();
    await client.query('SET statement_timeout = 0');

    console.log(`🚀 Iniciando Generación de MULTIVERSO: ${CONFIG.TOTAL_PLANES} Planes, ${CONFIG.ALUMNOS} Alumnos.`);
    console.time("Tiempo Total");

    try {
        await client.query('BEGIN');
        console.log("🧹 Limpiando base de datos...");
        await client.query('TRUNCATE historial, grupos_historicos, alumnos, materias, planes RESTART IDENTITY CASCADE');

        // 1. GENERAR PLANES
        console.log("📦 Creando Planes de Estudio...");
        const planesMap = [];

        for (let i = 0; i < CONFIG.TOTAL_PLANES; i++) {
            const nombre = NOMBRES_CARRERAS[i] || `Carrera Genérica ${i+1}`;
            const clavePlan = `PLAN-${String(i+1).padStart(2, '0')}`;

            const res = await client.query(
                "INSERT INTO planes (clave_plan, nombre_plan) VALUES ($1, $2) RETURNING id",
                [clavePlan, nombre]
            );
            planesMap.push({ index: i + 1, id: res.rows[0].id, clave: clavePlan });
        }

        // 2. GENERAR MATERIAS
        console.log("📚 Generando Malla Curricular...");
        let batchMaterias = [];
        let batchGrupos = [];

        for (let p of planesMap) {
            for (let s = 1; s <= CONFIG.SEMESTRES; s++) {
                for (let m = 1; m <= 6; m++) {
                    const claveMat = `P${p.index}-S${s}-M${m}`;
                    const nombreMat = `Materia ${s}.${m} (${p.clave})`;

                    let req = '[]';
                    if (s > 1) {
                        const claveReq = `P${p.index}-S${s-1}-M${m}`;
                        req = JSON.stringify([{ clave_materia: claveReq }]);
                    }

                    batchMaterias.push([claveMat, nombreMat, p.id, s, req]);

                    for(let periodoBack=1; periodoBack<=3; periodoBack++) {
                        const pAnt = getPeriodoAnterior(CONFIG.PERIODO_ACTUAL, periodoBack);
                        batchGrupos.push([claveMat, pAnt, Math.floor(Math.random()*15)+25, 40]);
                    }
                }
            }
        }

        console.log(`... Insertando ${batchMaterias.length} materias...`);
        // Usamos lotes más grandes para materias
        for (let i = 0; i < batchMaterias.length; i += 2000) {
            await insertarEnLotes(client, 'materias', ['clave_materia', 'nombre_materia', 'plan_id', 'semestre_materia', 'requisitos'], batchMaterias.slice(i, i + 2000));
        }

        console.log(`... Insertando capacidades...`);
        for (let i = 0; i < batchGrupos.length; i += 2000) {
            await insertarEnLotes(client, 'grupos_historicos', ['clave_materia', 'clave_periodo', 'inscritos', 'capacidad_teorica'], batchGrupos.slice(i, i + 2000));
        }

        // 3. GENERAR ALUMNOS Y KARDEX (SINCRONIZADO)
        console.log(`👥 Generando ${CONFIG.ALUMNOS} Alumnos...`);

        let batchAlumnos = [];
        let batchHistorial = [];

        for (let i = 0; i < CONFIG.ALUMNOS; i++) {
            const planAsignado = planesMap[Math.floor(Math.random() * planesMap.length)];
            const numControl = `25${i.toString().padStart(6, '0')}`; // ID Único
            const semestreActual = Math.floor(Math.random() * 9) + 1;

            // Agregar a Memoria
            batchAlumnos.push([numControl, planAsignado.id, semestreActual, 'Vigente Reingreso']);

            for (let s = 1; s < semestreActual; s++) {
                const periodoCursado = getPeriodoAnterior(CONFIG.PERIODO_ACTUAL, semestreActual - s);
                for (let m = 1; m <= 6; m++) {
                    const claveMat = `P${planAsignado.index}-S${s}-M${m}`;
                    const paso = Math.random() > 0.15;
                    const calif = paso ? 70 + Math.floor(Math.random()*30) : 50;
                    batchHistorial.push([numControl, claveMat, calif, periodoCursado, paso]);
                }
            }

            // --- CORRECCIÓN CRÍTICA ---
            // Insertamos cuando llegamos al tamaño del lote para mantener integridad referencial
            // Primero Alumnos -> Luego Historial -> Luego limpiar
            if (batchAlumnos.length >= CONFIG.BATCH_SIZE) {
                process.stdout.write('.'); // Progreso visual

                // 1. Insertar Alumnos PRIMERO (Para que existan los FK)
                await insertarEnLotes(client, 'alumnos', ['numero_control', 'plan_id', 'semestre_actual', 'estatus'], batchAlumnos);

                // 2. Insertar Historial DESPUÉS (Lotes pequeños dentro del lote grande)
                for(let k=0; k<batchHistorial.length; k+=1000) {
                    await insertarEnLotes(client, 'historial', ['numero_control', 'clave_materia', 'calificacion', 'periodo', 'aprobada'], batchHistorial.slice(k, k+1000));
                }

                // 3. Limpiar memoria
                batchAlumnos = [];
                batchHistorial = [];
            }
        }

        // Insertar remanentes (lo que sobró del último lote)
        if (batchAlumnos.length > 0) {
            console.log("\nGuardando últimos registros...");
            await insertarEnLotes(client, 'alumnos', ['numero_control', 'plan_id', 'semestre_actual', 'estatus'], batchAlumnos);

            for(let k=0; k<batchHistorial.length; k+=1000) {
                await insertarEnLotes(client, 'historial', ['numero_control', 'clave_materia', 'calificacion', 'periodo', 'aprobada'], batchHistorial.slice(k, k+1000));
            }
        }

        await client.query('COMMIT');
        console.timeEnd("Tiempo Total");
        console.log("\n✅ ¡MULTIVERSO GENERADO CON ÉXITO!");

    } catch (e) {
        await client.query('ROLLBACK');
        console.error("❌ Error Fatal:", e);
    } finally {
        pool.end();
    }
}

generarMultiverso();