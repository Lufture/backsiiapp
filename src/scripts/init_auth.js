require('dotenv').config({ path: '../.env' }); // Ajusta la ruta si tu .env está en otro lado
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function initAuth() {
  const client = await pool.connect();
  console.log("Inicializando Sistema de Autenticación...");

  try {
    // 1. Crear Tabla de Usuarios
    await client.query(`
      CREATE TABLE IF NOT EXISTS usuarios (
        id SERIAL PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        nombre_completo VARCHAR(100),
        rol VARCHAR(20) DEFAULT 'admin',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log("✅ Tabla 'usuarios' verificada.");

    // 2. Datos del Admin (CÁMBIALOS AQUÍ SI QUIERES OTROS)
    const ADMIN_USER = 'director';
    const ADMIN_PASS = 'Cetech2025!'; // <--- Contraseña que usarás para entrar

    // 3. Encriptar contraseña
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(ADMIN_PASS, salt);

    // 4. Insertar o Actualizar Admin
    // Usamos ON CONFLICT para no duplicar si corres el script 2 veces
    await client.query(`
      INSERT INTO usuarios (username, password_hash, nombre_completo, rol)
      VALUES ($1, $2, 'Director Académico', 'admin')
      ON CONFLICT (username)
      DO UPDATE SET password_hash = $2;
    `, [ADMIN_USER, hash]);

    console.log(`✅ Usuario creado: ${ADMIN_USER} / ${ADMIN_PASS}`);
    console.log("⚠️ ¡Borra este script o cambia la contraseña antes de producción!");

  } catch (error) {
    console.error("❌ Error:", error);
  } finally {
    client.release();
    pool.end();
  }
}

initAuth();