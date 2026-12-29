const express = require('express');
const router = express.Router();
const reportDiarioController = require('../controllers/reportDiarioController');

// 1. Obtener contexto para emitir report (PWA)
router.get('/contexto/:id_proyecto', reportDiarioController.getReportContexto);

// 2. Obtener todos los reports de una OT (Torre de Control)
router.get('/proyecto/:id_proyecto', reportDiarioController.getReportsPorProyecto);

// 2.1 Obtener bandeja consolidada de pendientes para el Analista de Control de Gestión (PMO)
router.get('/pendientes-analista', reportDiarioController.getPendientesAnalista);

// 2.2 Obtener bandeja de reports pendientes y concluidos del usuario en PWA (Spec 57 / REQ-025)
router.get('/usuario/pendientes', reportDiarioController.getReportsPendientesUsuario);

// 3. Registrar Inicio de Jornada (Momento 1: Control de Flota)
router.post('/inicio-jornada', reportDiarioController.guardarInicioJornada);

// 4. Guardar y sellar report diario desde PWA (Momento 2 + Report Mandante)
router.post('/', reportDiarioController.guardarReportDiario);
router.post('/guardar', reportDiarioController.guardarReportDiario);

// 4.0 Retorno autónomo idempotente desde PWA (sin exigir report cerrado/firmado)
router.post('/retorno-autonomo', reportDiarioController.iniciarRetornoAutonomo);

// 4. Validar report diario por el analista
router.post('/:id/validar', reportDiarioController.validarReportDiario);
router.put('/:id/validar', reportDiarioController.validarReportDiario);

// 4.0.1 Solo liquidación interna RRHH / ITS con PIN FES (SPEC-088 INV-14 / REQ-1203)
router.post('/:id/liquidacion-rrhh', (req, res, next) => {
  req.body = req.body || {};
  req.body.solo_liquidacion_rrhh = true;
  return reportDiarioController.validarReportDiario(req, res, next);
});

// 4.0.2 Despacho discrecional Opt-In diferido de copia al cliente mandante (SPEC-140 v2.0 / REQ-1203)
router.post('/:id/despachar-cliente', reportDiarioController.despacharCopiaClienteReport);

// 4.1 Obtener PDF Oficial de Faena o Streaming Auto-Reparable (SPEC-098)
router.get('/:id/pdf', reportDiarioController.obtenerPdfReportDiario);

// 4.2 Anular report diario y reenumerar correlativos 1..N (SPEC-142)
router.post('/:id/anular', reportDiarioController.anularReportDiario);

// 5. Resumen de Estado de Pago (EDP) y Conciliación Financiera (Spec 38)
router.get('/edp/resumen/:id_proyecto', reportDiarioController.getResumenEDP);

// 5.1 Simulación rápida de opciones de corte EDP (SPEC-139 / REQ-1190)
router.post('/edp/simular-opciones', reportDiarioController.simularOpcionesCorte);

// 6. Registro de Facturación y Cierre de Servicio (Spec 38)
router.post('/edp/cerrar-facturacion', reportDiarioController.cerrarFacturacion);

// 7. Auditoría y Alertas de SLA 13:00 hrs (Spec 57 / REQ-026)
router.get('/sla/auditar', reportDiarioController.auditarSLA);
router.post('/sla/ejecutar-alertas', reportDiarioController.ejecutarAlertasSLA);

// 8. Normalización de Evidencias Físicas y Regularización Manual (REQ-1000)
router.post('/:id/adjuntar-respaldo-fisico', reportDiarioController.adjuntarRespaldoFisico);
router.post('/regularizar-manual', reportDiarioController.regularizarReporteManual);

// 9. Rectificación Retroactiva de Operador y Rigger (SPEC-077 / REQ-1043)
router.post('/proyecto/:id_proyecto/rectificar-tripulacion', reportDiarioController.rectificarTripulacionProyecto);


// 10. Bandeja y Guardado Unificado PWA V2 (SPEC-130)
router.get('/pwa-v2/servicios-ventana', reportDiarioController.getServiciosVentanaPwaV2);
router.post('/pwa-v2/guardar-unificado', reportDiarioController.guardarReportUnificadoPwaV2);

module.exports = router;

