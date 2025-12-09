const predictionService = require('../services/prediction.service');
const schoolRepo = require('../repositories/school.repository');

// --- MOCKING ---
jest.mock('../repositories/school.repository');

describe('Prediction Service - Lógica de Negocio', () => {

    // Limpiamos los mocks antes de cada prueba
    beforeEach(() => {
        jest.clearAllMocks();
    });

    test('Debe calcular correctamente la demanda y los grupos sugeridos', async () => {
        // 1. PREPARAR DATOS SIMULADOS (MOCKS)

        // Simulamos 2 materias: Matemáticas (Sem 1) y Física (Sem 1)
        schoolRepo.getMateriasByPlan.mockResolvedValue([
            { clave_materia: 'MAT-1', nombre_materia: 'Matemáticas I', semestre_materia: 1, requisitos: [] },
            { clave_materia: 'FIS-1', nombre_materia: 'Física I', semestre_materia: 1, requisitos: [] }
        ]);

        // Simulamos 50 alumnos de 1er semestre
        const alumnosMock = Array(50).fill({ numero_control: '123', semestre_actual: 0 });
        schoolRepo.getAlumnosActivos.mockResolvedValue(alumnosMock);

        // Simulamos que nadie ha cursado nada (son nuevos)
        schoolRepo.getHistorial.mockResolvedValue([]);

        // Simulamos capacidad de 25 alumnos por salón
        schoolRepo.getCapacidades.mockResolvedValue({ 'MAT-1': 25, 'FIS-1': 25 });

        // Simulamos tendencia histórica (para evitar errores, aunque no probemos eso aquí)
        schoolRepo.getTendenciaHistorica.mockResolvedValue({});

        // 2. EJECUTAR EL SERVICIO
        const resultado = await predictionService.generarPrediccion(1);

        // 3. VALIDAR RESULTADOS (ASSERTIONS)

        // Buscamos Matemáticas en el resultado
        const mate = resultado.prediccion.find(m => m.clave === 'MAT-1');

        expect(mate).toBeDefined();
        expect(mate.demanda).toBe(50); // 50 alumnos piden la materia
        expect(mate.grupos).toBe(2);   // 50 alumnos / 25 capacidad = 2 grupos
        expect(resultado.total_estudiantes).toBe(50);
    });

    test('Debe detectar un Cuello de Botella (Bloqueo Académico)', async () => {
        // ESCENARIO:
        // Materia A (Sem 1) es requisito de Materia B (Sem 2).
        // El alumno reprobó Materia A.

        schoolRepo.getMateriasByPlan.mockResolvedValue([
            { clave_materia: 'A', nombre_materia: 'Basica', semestre_materia: 1, requisitos: [] },
            { clave_materia: 'B', nombre_materia: 'Avanzada', semestre_materia: 2, requisitos: [{ clave_materia: 'A' }] }
        ]);

        schoolRepo.getAlumnosActivos.mockResolvedValue([{ numero_control: 'X1', semestre_actual: 1 }]);

        schoolRepo.getHistorial.mockResolvedValue([
            { numero_control: 'X1', clave_materia: 'A', aprobada: false }
        ]);

        // CORRECCIÓN AQUÍ: Capacidad bajita para activar la alerta con 1 alumno
        schoolRepo.getCapacidades.mockResolvedValue({ 'A': 1 });

        schoolRepo.getTendenciaHistorica.mockResolvedValue({});

        // EJECUTAR
        const resultado = await predictionService.generarPrediccion(1);

        // VALIDAR
        // 2. La materia A debe aparecer en "analisis_botellas"
        const cuelloBotella = resultado.analisis_botellas.find(m => m.clave === 'A');

        expect(cuelloBotella).toBeDefined();
        expect(cuelloBotella.alumnos_bloqueados).toBeGreaterThan(0);
        expect(cuelloBotella.tipo).toBe('academico');
    });
    test('Debe manejar Correquisitos correctamente (Mismo semestre)', async () => {
        // ESCENARIO:
        // Materia X (Sem 1) y Materia Y (Sem 1).
        // Y pide X como requisito.
        // Como son del mismo semestre, NO debe bloquear.

        schoolRepo.getMateriasByPlan.mockResolvedValue([
            { clave_materia: 'X', nombre_materia: 'Teoria', semestre_materia: 1, requisitos: [] },
            { clave_materia: 'Y', nombre_materia: 'Lab', semestre_materia: 1, requisitos: [{ clave_materia: 'X' }] }
        ]);

        schoolRepo.getAlumnosActivos.mockResolvedValue([{ numero_control: 'Z1', semestre_actual: 0 }]);
        schoolRepo.getHistorial.mockResolvedValue([]); // Nada aprobado
        schoolRepo.getCapacidades.mockResolvedValue({});
        schoolRepo.getTendenciaHistorica.mockResolvedValue({});

        // EJECUTAR
        const resultado = await predictionService.generarPrediccion(1);

        // VALIDAR
        // Ambas materias deben tener demanda 1
        const matX = resultado.prediccion.find(m => m.clave === 'X');
        const matY = resultado.prediccion.find(m => m.clave === 'Y');

        expect(matX.demanda).toBe(1);
        expect(matY.demanda).toBe(1); // ¡Se permitió aunque no haya pasado X!
    });

});