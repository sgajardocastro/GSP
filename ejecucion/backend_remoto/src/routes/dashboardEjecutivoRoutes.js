const express = require('express');
const router = express.Router();
const dashboardEjecutivoController = require('../controllers/dashboardEjecutivoController');
const { verifyToken } = require('../middleware/authMiddleware');

router.get('/ejecutivo', verifyToken, dashboardEjecutivoController.getDashboardEjecutivo);
router.get('/exportar-bi-excel', verifyToken, dashboardEjecutivoController.exportarDataWarehouseBIExcel);
router.patch('/equipo/:id_equipo/costo-fijo', verifyToken, dashboardEjecutivoController.actualizarCostoFijoEquipo);

module.exports = router;
