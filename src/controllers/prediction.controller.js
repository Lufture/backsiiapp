const predictionService = require('../services/prediction.service');
const schoolRepo = require('../repositories/school.repository');

class PredictionController {

    async getPlanes(req, res) {
        try {
            const planes = await schoolRepo.getPlanes();
            res.json(planes);
        } catch (error) {
            res.status(500).json({ error: error.message });
        }
    }

    async calcularPrediccionGeneral(req, res) {
        const { plan_id } = req.body;
        if (!plan_id) return res.status(400).json({ error: "Falta plan_id" });

        try {
            const resultado = await predictionService.generarPrediccion(plan_id);
            res.json(resultado);
        } catch (error) {
            console.error(error);
            res.status(500).json({ error: "Error interno" });
        }
    }

    async calcularPrediccionAlumno(req, res) {
        const { plan_id, numero_control } = req.body;

        console.log(`🔎 Buscando Alumno: ${numero_control} en Plan ID: ${plan_id}`); // <--- LOG 1

        if (!plan_id || !numero_control) return res.status(400).json({ error: "Faltan datos" });

        try {
            const resultado = await predictionService.generarPrediccion(plan_id, numero_control);

            console.log("📦 Resultado del Servicio:", resultado.info_alumno ? "Alumno Encontrado" : "Alumno NULL"); // <--- LOG 2

            if (!resultado.info_alumno) {
                return res.status(404).json({ error: "Alumno no encontrado en este plan." });
            }

            res.json({
                alumno: resultado.info_alumno,
                materias_sugeridas: resultado.prediccion
            });
        } catch (error) {
            console.error("❌ Error:", error);
            res.status(500).json({ error: "Error calculando alumno" });
        }
    }
}

module.exports = new PredictionController();