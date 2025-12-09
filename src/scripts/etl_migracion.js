require('dotenv').config({ path: '../.env' });
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 300000,
});

async function ejecutarETL() {
  const client = await pool.connect();
  console.log("INICIANDO ETL CON LÓGICA DE PERIODOS...");
  console.time("Tiempo ETL");

  try {
    await client.query('BEGIN');
    await client.query('TRUNCATE historial, grupos_historicos, alumnos, materias, planes RESTART IDENTITY CASCADE');

    // 1. PLANES
    console.log("Migrando Planes...");
    await client.query(`
      INSERT INTO planes (clave_plan, nombre_plan)
      SELECT DISTINCT clave_plan_estudios_view, nombre_plan
      FROM raw_estudiantes WHERE clave_plan_estudios_view IS NOT NULL
    `);

    // 2. MATERIAS
    console.log("Migrando Materias...");
    await client.query(`
      INSERT INTO materias (clave_materia, nombre_materia, plan_id, semestre_materia, creditos, requisitos)
      SELECT DISTINCT rm.clave_materia, rm.nombre_materia, p.id, rm.semestre_materia,
      CAST(rm.creditos AS INTEGER),
      CASE WHEN rm.requisitos IS NULL OR rm.requisitos = '' THEN '[]'::jsonb ELSE rm.requisitos::jsonb END
      FROM raw_materias rm
      JOIN planes p ON rm.clave_plan_estudios_view = p.clave_plan
      ON CONFLICT (clave_materia) DO NOTHING;
    `);

    // 3. ALUMNOS
    console.log("Migrando Alumnos...");
    await client.query(`
      INSERT INTO alumnos (numero_control, plan_id, semestre_actual, estatus)
      SELECT DISTINCT re.numero_control, p.id, re.semestre, re.estatus
      FROM raw_estudiantes re
      JOIN planes p ON re.clave_plan_estudios_view = p.clave_plan
    `);

    // 4. HISTORIAL (CON PERIODO)
    console.log("Migrando Historial (Con Periodos)...");
    await client.query(`
      INSERT INTO historial (numero_control, clave_materia, calificacion, periodo, aprobada)
      SELECT
        rc.numero_control, rc.clave_materia, rc.calificacion, rc.clave_periodo,
        CASE WHEN rc.calificacion >= 70 THEN true ELSE false END
      FROM raw_calificaciones rc
      JOIN alumnos a ON rc.numero_control = a.numero_control
      JOIN materias m ON rc.clave_materia = m.clave_materia
    `);

    // 5. GRUPOS HISTÓRICOS (Detallado por periodo)
    // Aquí guardamos la "foto" de cada periodo para calcular promedios después
    console.log("Migrando Grupos Históricos...");
    await client.query(`
      INSERT INTO grupos_historicos (clave_materia, clave_periodo, inscritos, capacidad_teorica)
      SELECT
        clave_materia, clave_periodo,
        MAX(num_inscritos), -- Usamos MAX porque en raw salen repetidos por horario, queremos el dato del grupo
        MAX(capacidad)
      FROM raw_grupos
      WHERE clave_materia IN (SELECT clave_materia FROM materias)
      GROUP BY id_grupo, clave_materia, clave_periodo
    `);

    await client.query('COMMIT');
    console.timeEnd("Tiempo ETL");
    console.log("ETL Completado.");

  } catch (error) {
    await client.query('ROLLBACK');
    console.error("Error:", error);
  } finally {
    client.release();
    pool.end();
  }
}

ejecutarETL();