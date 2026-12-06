const express = require('express');
const router = express.Router();
const dashboardEjecutivoController = require('../controllers/dashboardEjecutivoController');

router.get('/ejecutivo', dashboardEjecutivoController.getDashboardEjecutivo);
router.patch('/equipo/:id_equipo/costo-fijo', dashboardEjecutivoController.actualizarCostoFijoEquipo);

module.exports = router;
