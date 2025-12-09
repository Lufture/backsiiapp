// migracion.js
require('dotenv').config();
const { Pool } = require('pg');

const pool = new Pool({
  user: 'finalis_user',       // TU USUARIO
  host: 'dpg-d4k6qdbe5dus73f1mb8g-a.virginia-postgres.render.com',
  database: 'finalis', // TU BASE DE DATOS
  password: '4HeQorjMnDClImI2xq2ZsmZVoMmGTzri',      // TU CONTRASEÑA
  port: 5432,
});

async function migrarDatos() {
  const client = await pool.connect();
  console.log("🚀 Iniciando migración de datos...");

  try {
    await client.query('BEGIN'); // Iniciar transacción

    // 1. LIMPIAR TABLAS CLEAN (Para evitar duplicados si corres esto 2 veces)
    console.log("🧹 Limpiando tablas destino...");
    await client.query('TRUNCATE historial, alumnos, materias, planes RESTART IDENTITY CASCADE');

    // 2. MIGRAR PLANES
    // Sacamos los planes unicos desde la tabla de estudiantes (que tiene el nombre bonito)
    console.log("📦 Migrando Planes de Estudio...");
    await client.query(`
      INSERT INTO planes (clave_plan, nombre_plan)
      SELECT DISTINCT clave_plan_estudios_view, nombre_plan
      FROM raw_estudiantes
      WHERE clave_plan_estudios_view IS NOT NULL
    `);

    // 3. MIGRAR MATERIAS
    // Cruzamos raw_materias con la nueva tabla planes para obtener el ID
    console.log("📚 Migrando Materias (Ignorando JSON corrupto)...");
    await client.query(`
      INSERT INTO materias (clave_materia, nombre_materia, plan_id, semestre_materia, creditos)
      SELECT DISTINCT
        rm.clave_materia,
        rm.nombre_materia,
        p.id,
        rm.semestre_materia,
        CAST(rm.creditos AS INTEGER)
      FROM raw_materias rm
      JOIN planes p ON rm.clave_plan_estudios_view = p.clave_plan
    `);

    // 4. MIGRAR ALUMNOS
    console.log("👨‍🎓 Migrando Alumnos...");
    await client.query(`
      INSERT INTO alumnos (numero_control, plan_id, semestre_actual, estatus)
      SELECT DISTINCT
        re.numero_control,
        p.id,
        re.semestre,
        re.estatus
      FROM raw_estudiantes re
      JOIN planes p ON re.clave_plan_estudios_view = p.clave_plan
    `);

    // 5. MIGRAR HISTORIAL (CALIFICACIONES)
    // Aquí aplicamos la regla: Aprobado si calificación >= 70
    console.log("📜 Migrando Historial Académico...");
    await client.query(`
      INSERT INTO historial (numero_control, clave_materia, calificacion, periodo, aprobada)
      SELECT
        rc.numero_control,
        rc.clave_materia,
        rc.calificacion,
        rc.clave_periodo,
        CASE WHEN rc.calificacion >= 70 THEN true ELSE false END
      FROM raw_calificaciones rc
      -- Hacemos un JOIN interno para asegurar que el alumno existe en nuestra tabla limpia
      JOIN alumnos a ON rc.numero_control = a.numero_control
    `);

    await client.query('COMMIT'); // Guardar cambios
    console.log("✅ ¡Migración completada con éxito!");

  } catch (error) {
    await client.query('ROLLBACK'); // Si algo falla, deshacer todo
    console.error("❌ Error en la migración:", error);
  } finally {
    client.release();
    pool.end();
  }
}

migrarDatos();