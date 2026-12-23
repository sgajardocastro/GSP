const express = require('express');
const router = express.Router();
const viajeController = require('../controllers/viajeController');
const reportDiarioController = require('../controllers/reportDiarioController');

// 1. Acceso Móvil por Usuario (PWA)
router.get('/usuario/activo', viajeController.getViajeActivo);
router.get('/usuario/:id_user/activo', viajeController.getViajeActivo);

// 1.B Cierre Administrativo PMO (REQ-1201)
router.post('/cerrar-administrativo/:id_log', viajeController.cerrarViajeAdministrativo);
router.post('/:id_log/cerrar-administrativo', viajeController.cerrarViajeAdministrativo);

// 1.C Gestión Multi-Viaje, Madrugada y Validación PIN FES RRHH (SPEC-088 §6.18 / SPEC-105 §14 / REQ-1273)
// IMPORTANTE: Declaradas ANTES de '/:token' para evitar colisión de parámetro dinámico en Express
router.post('/tramo', viajeController.crearViajeTramoPmo);
router.post('/registrar-tramo', viajeController.crearViajeTramoPmo);
router.put('/tramo/:id_log', viajeController.actualizarViajeTramoPmo);
router.put('/:id_log/tramo', viajeController.actualizarViajeTramoPmo);
router.post('/tramo/:id_log/validar-rrhh', viajeController.validarViajeRrhhFes);
router.post('/:id_log/validar-rrhh', viajeController.validarViajeRrhhFes);
router.post('/tramo/:id_log/anular', viajeController.anularViajeTramoPmo);
router.post('/:id_log/anular', viajeController.anularViajeTramoPmo);

// 3. Gestión desde CRM / Torre de Control (antes de /:token)
router.post('/asignar', viajeController.crearOAsignarViaje);
router.get('/proyecto/:id_proyecto', viajeController.getViajesPorProyecto);

// 2. Acceso Móvil por Token (Público / PWA)
router.get('/:token', viajeController.getViajePorToken);
router.post('/:token/salida', viajeController.registrarSalida);
router.post('/:token/combustible', viajeController.registrarCombustible);
router.post('/:token/llegada', viajeController.registrarLlegada);
router.post('/:token/ping', viajeController.registrarPing);

// Alias de compatibilidad hacia el servicio canónico de Report Diario
router.post('/:token/reporte-diario', (req, res, next) => {
  req.body.token_viaje = req.params.token;
  return reportDiarioController.guardarReportDiario(req, res, next);
});

module.exports = router;
