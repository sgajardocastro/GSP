const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const routerApi = require('./src/routes');
const { qaSilentMiddleware } = require('./src/utils/qaSilentContext');

const app = express();
const fileUpload = require('express-fileupload');
//const port = 3002;

app.use(bodyParser.json({ limit: '50mb' }));
app.use(bodyParser.urlencoded({ limit: '50mb', extended: true }));
app.use(fileUpload({
    limits: { fieldSize: 50 * 1024 * 1024, fileSize: 50 * 1024 * 1024 }
}));
app.use(cors(/*{
    origin: 'http://localhost:3000' 
}*/));
app.use(qaSilentMiddleware);

routerApi(app);

const PORT = process.env.PORT || 3006;
app.listen(PORT, ()=> {
    console.log("Servidor iniciado en http://localhost:" + PORT);

    // Seed idempotente de los 15 roles canónicos RBAC (SPEC-106 / REQ-1274 / SUP-20261224-01)
    const { ensureCanonicalRoles } = require('./src/database/ensureCanonicalRoles');
    ensureCanonicalRoles().catch((e) => {
        console.warn('[RBAC-SEED] Error al verificar/sembrar roles canónicos en arranque:', e.message);
    });

    const isProd = process.env.APP_ENV === 'prod' || process.env.NODE_ENV === 'production' || process.env.DB_SCHEMA === 'sch_leangsp_prod';
    const enableWorkers = isProd || process.env.ENABLE_BACKGROUND_WORKERS === 'true';

    // Worker de Rollover Automático de Jornadas 12h y Días Omitidos (SPEC-088 INV-16 / REQ-1203)
    // Solo mantiene al día el estado en BD sin emitir alertas externas a clientes.
    const reportDiarioController = require('./src/controllers/reportDiarioController');
    const INTERVALO_ROLLOVER_MS = 15 * 60 * 1000;
    setInterval(() => {
        reportDiarioController.ejecutarRolloverJornadasGlobal().catch((e) => {
            console.warn('[WORKER-ROLLOVER] Error en ejecución periódica:', e.message);
        });
    }, INTERVALO_ROLLOVER_MS);
    console.log("[WORKER-ROLLOVER] Worker de rollover automático 12h iniciado (intervalo: 15 min).");

    if (!enableWorkers) {
        console.log("[WORKERS] Ambiente DEV detectado: Workers automáticos de alertas (SLA 13:00 hrs y Mantenimiento) desactivados para evitar envíos programados de prueba a usuarios reales.");
        return;
    }

    // Worker Auditor de SLA PMO 13:00 hrs: DESACTIVADO por defecto por gobernanza operativa (REQ-1226)
    if (process.env.ENABLE_SLA_WORKER === 'true') {
        const slaAuditorService = require('./src/services/slaAuditorService');
        const INTERVALO_SLA_MS = 15 * 60 * 1000; // cada 15 minutos
        setInterval(async () => {
            try {
                const res = await slaAuditorService.ejecutarAlertasSLA();
                if (res.total_alertadas > 0) {
                    console.log(`[WORKER-SLA] Alertas enviadas para ${res.total_alertadas} OT(s) a Yiara y Jorge.`);
                }
            } catch (e) {
                console.warn('[WORKER-SLA] Error en ejecución periódica:', e.message);
            }
        }, INTERVALO_SLA_MS);
        console.log("[WORKER-SLA] Worker auditor de SLA PMO iniciado (intervalo: 15 min).");
    } else {
        console.log("[WORKER-SLA] Worker auditor de SLA PMO 13:00 hrs DESACTIVADO (REQ-1226).");
    }

    // Iniciar Worker Auditor de Mantenimiento Flota (Spec 67)
    const mantenimientoAlertasService = require('./src/services/mantenimientoAlertasService');
    const INTERVALO_MNT_MS = 30 * 60 * 1000; // cada 30 minutos
    setInterval(async () => {
        try {
            await mantenimientoAlertasService.ejecutarAlertasMantenimiento(9);
        } catch (e) {
            console.warn('[WORKER-MNT] Error en ejecución periódica:', e.message);
        }
    }, INTERVALO_MNT_MS);
    console.log("[WORKER-MNT] Worker auditor de Mantenimiento Flota iniciado (intervalo: 30 min).");
});