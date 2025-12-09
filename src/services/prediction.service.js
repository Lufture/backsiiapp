const schoolRepo = require('../repositories/school.repository');

class PredictionService {

    async generarPrediccion(planId, alumnoObjetivo = null) {
        // 1. OBTENER DATOS (Agregamos la tendencia histórica)
        const materias = await schoolRepo.getMateriasByPlan(planId);
        const alumnos = await schoolRepo.getAlumnosActivos(planId, alumnoObjetivo);
        const historialRaw = await schoolRepo.getHistorial(planId);
        const capacidades = await schoolRepo.getCapacidades();
        const tendencias = await schoolRepo.getTendenciaHistorica(planId); // <--- NUEVO

        const mapMaterias = {};
        materias.forEach(m => {
            mapMaterias[m.clave_materia] = {
                ...m,
                demanda: 0,
                bloqueos_academicos: 0 // Renombramos para ser claros
            };
        });

        // ... (Mapeo de historial y lógica de alumnos sigue igual) ...
        const historialAlumno = {};
        historialRaw.forEach(row => {
            if (!historialAlumno[row.numero_control]) historialAlumno[row.numero_control] = {};
            historialAlumno[row.numero_control][row.clave_materia] = row.aprobada;
        });

        // 3. ALGORITMO CORE (Ligeramente ajustado)
        alumnos.forEach(alumno => {
            const kardex = historialAlumno[alumno.numero_control] || {};
            const semestreObjetivo = alumno.semestre_actual + 1;

            Object.values(mapMaterias).forEach(materia => {
                if (kardex[materia.clave_materia] === true) return;

                const requisitos = materia.requisitos || [];
                let cumpleRequisitos = true;
                let materiaBloqueante = null;

                for (let req of requisitos) {
                    const infoRequisito = mapMaterias[req.clave_materia];
                    if (!infoRequisito) continue;

                    if (kardex[req.clave_materia] !== true) {
                        if (infoRequisito.semestre_materia < materia.semestre_materia) {
                            cumpleRequisitos = false;
                            materiaBloqueante = req.clave_materia;
                            break;
                        }
                    }
                }

                if (cumpleRequisitos) {
                    if (materia.semestre_materia <= semestreObjetivo) {
                        mapMaterias[materia.clave_materia].demanda++;
                    }
                } else {
                    // Contamos bloqueo ACADÉMICO (Prerrequisitos no cumplidos)
                    if (materiaBloqueante && mapMaterias[materiaBloqueante]) {
                         if (materia.semestre_materia <= semestreObjetivo) {
                             mapMaterias[materiaBloqueante].bloqueos_academicos++;
                         }
                    }
                }
            });
        });

        // 4. ANÁLISIS DE TENDENCIAS Y CUELLOS DE BOTELLA
        const reportePrediccion = [];
        const listaCuellosBotella = [];

        Object.values(mapMaterias).forEach(m => {
            if (m.demanda > 0) {
                const cap = capacidades[m.clave_materia] || 35;

                // DATOS HISTÓRICOS
                const historia = tendencias[m.clave_materia] || { promedio: 0, maximo: 0 };

                // CALCULOS DE GRUPOS
                const gruposNecesarios = Math.ceil(m.demanda / cap);
                const gruposHistoricos = Math.ceil(historia.promedio / cap) || 1; // Mínimo 1 para no dividir por 0

                // DTO para la tabla
                reportePrediccion.push({
                    clave: m.clave_materia,
                    nombre: m.nombre_materia,
                    semestre: m.semestre_materia,
                    demanda: m.demanda,
                    capacidad: cap,
                    grupos: gruposNecesarios,
                    // Extra data para análisis si quieres mostrarlo
                    crecimiento: m.demanda - historia.promedio
                });

                // DETECCIÓN DE CUELLO DE BOTELLA (La lógica que pediste)
                // Criterio 1: Crecimiento Abrupto (Necesita más grupos que el promedio histórico)
                const crecimientoGrupos = gruposNecesarios - gruposHistoricos;

                // Criterio 2: Bloqueo Académico Masivo (Mucha gente atorada aquí)
                // Definimos "masivo" como más del 50% de la capacidad de un grupo
                const esTapónAcademico = m.bloqueos_academicos > (cap * 0.5);

                if (crecimientoGrupos >= 1 || esTapónAcademico) {
                    let razon = "";
                    if (crecimientoGrupos >= 1) razon = `Crecimiento: Requiere +${crecimientoGrupos} grupos vs histórico.`;
                    if (esTapónAcademico) razon = `Tapón Académico: ${m.bloqueos_academicos} alumnos reprobados aquí.`;

                    // Si tiene ambas, concatenamos
                    if (crecimientoGrupos >= 1 && esTapónAcademico) {
                        razon = `CRÍTICO: Demanda sube +${crecimientoGrupos} grupos y retiene a ${m.bloqueos_academicos} alumnos.`;
                    }

                    listaCuellosBotella.push({
                        clave: m.clave_materia,
                        nombre: m.nombre_materia,
                        alumnos_bloqueados: m.demanda, // Usamos la demanda actual como magnitud
                        razon_detallada: razon, // <--- Enviamos el porqué
                        tipo: crecimientoGrupos >= 1 ? 'demanda' : 'academico'
                    });
                }
            }
        });

        // Ordenar reporte
        reportePrediccion.sort((a, b) => b.demanda - a.demanda);

        // Ordenar y cortar cuellos de botella (Top 5 más críticos)
        const topTapones = listaCuellosBotella
            .sort((a, b) => b.alumnos_bloqueados - a.alumnos_bloqueados)
            .slice(0, 6);

        let infoAlumno = null;
        if(alumnoObjetivo && alumnos.length > 0) {
            infoAlumno = {
                nombre: alumnos[0].numero_control,
                semestre: alumnos[0].semestre_actual,
                plan: alumnos[0].nombre_plan
            };
        }

        return {
            prediccion: reportePrediccion,
            analisis_botellas: topTapones, // Ahora incluye la razón basada en tendencias
            info_alumno: infoAlumno,
            total_estudiantes: alumnos.length
        };
    }
}

module.exports = new PredictionService();