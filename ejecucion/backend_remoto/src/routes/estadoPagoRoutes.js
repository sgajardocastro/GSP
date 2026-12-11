const express = require('express');
const router = express.Router();
const estadoPagoController = require('../controllers/estadoPagoController');
const reportDiarioController = require('../controllers/reportDiarioController');

// 1. Telemetría y Desplazamiento
router.post('/telemetria/ping', estadoPagoController.registrarPingDesplazamiento);

// 2. Reportes Diarios
router.post('/reportes-diarios', estadoPagoController.crearReporteDiario);
router.get('/proyectos/:id/reportes-diarios', estadoPagoController.getReportesDiariosPorProyecto);

// 3. Estados de Pago (EDP) Periódicos y Perspectiva Contabilidad (Spec 100 / REQ-1069 / SPEC-139 / REQ-1190)
router.get('/perspectiva-contabilidad', estadoPagoController.getPerspectivaContabilidad);
router.post('/emitir-corte', estadoPagoController.emitirCorteEdp);
router.post('/:id_edp/anular-borrador', estadoPagoController.anularBorradorEdp);
router.post('/:id_edp/reversar', estadoPagoController.reversarEdp);
router.post('/', estadoPagoController.crearEstadoPago);
router.post('/crear', estadoPagoController.crearEstadoPago);
router.get('/proyecto/:id_proyecto/resumen', reportDiarioController.getResumenEDP);
router.get('/resumen/:id_proyecto', reportDiarioController.getResumenEDP);
router.get('/proyecto/:id_proyecto', estadoPagoController.getEstadosPagoPorProyecto);
router.get('/proyectos/:id', estadoPagoController.getEstadosPagoPorProyecto);

// 4. Dossier PDF Oficial de Estado de Pago
router.get('/proyecto/:id_proyecto/pdf', estadoPagoController.generarPdfEdp);
router.get('/:id_edp/pdf', estadoPagoController.generarPdfEdp);

// 5. Cierre, Facturación y Estado
router.post('/:id_edp/estado', estadoPagoController.actualizarEstadoEdp);
router.put('/:id_edp/config-dossier', estadoPagoController.actualizarConfigDossierEdp);
router.post('/:id_edp/config-dossier', estadoPagoController.actualizarConfigDossierEdp);
router.put('/:id_edp/observaciones', estadoPagoController.actualizarObservacionesEdp);
router.post('/:id_edp/observaciones', estadoPagoController.actualizarObservacionesEdp);
router.put('/:id_edp/fechas', estadoPagoController.actualizarFechasEdp);
router.post('/:id_edp/fechas', estadoPagoController.actualizarFechasEdp);
router.put('/:id_edp/jornadas', estadoPagoController.actualizarJornadasBorradorEdp);
router.delete('/:id_edp/edicion-manual', estadoPagoController.restaurarLineasCotizacionEdp);
router.post('/:id/factura-erp', estadoPagoController.adjuntarFacturaErp);

// 6. Imputación Costos Operacionales Reales
router.post('/costos', estadoPagoController.imputarCostoServicio);

// 7. Visor 360 Margen Operacional
router.get('/proyectos/:id/visor-360', estadoPagoController.getVisor360Proyecto);

// 8. Ajustes Exclusivos de Tesorería (Pamela) y Administrador (Spec 57 / Spec 59)
router.post('/ajustes-tesoreria', estadoPagoController.guardarAjustesTesoreria);

// 9. Firma FES y Despacho Condicional del Comercial y Circuito de 3 Firmas EDP (Spec 57 / REQ-028)
router.post('/firmar-comercial', estadoPagoController.firmarComercialEdp);
router.post('/firmar-paso', estadoPagoController.firmarPasoEdp);
router.post('/:id_edp/despachar-cliente', estadoPagoController.despacharEdpCliente);

// 10. Requerimiento de Cambio / RFC de EDP y Notificación Omnicanal (Spec 59 / REQ-037)
router.post('/solicitar-modificacion', estadoPagoController.solicitarModificacionEDP);
router.post('/resolver-solicitud-modificacion', estadoPagoController.resolverSolicitudModificacionEDP);

// 11. Soporte Documental: OC, Reconocimiento Automático PDF DTE (Laudus/SII) y Multi-Factura (Spec 60 / Spec 101 / REQ-1070)
router.post('/parsear-dte-pdf', estadoPagoController.parsearFacturaDtePdfEndpoint);
router.post('/parsear-oc-pdf', estadoPagoController.parsearOcPdfEndpoint);
router.post('/soporte-documental', estadoPagoController.guardarSoporteDocumentalEDP);
router.post('/proyecto/:id_proyecto/soporte-documental', estadoPagoController.guardarSoporteDocumentalEDP);
router.delete('/proyecto/:id_proyecto/dte/:id_dte', estadoPagoController.eliminarFacturaDteEDP);
router.delete('/:id_edp/dte/:id_factura_dte', estadoPagoController.eliminarFacturaDteEdp);
router.get('/proyecto/:id_proyecto/cotizacion-pdf', estadoPagoController.descargarPdfCotizacionProyecto);
router.get('/dte-pdf/:filename', estadoPagoController.verPdfFacturaDte);
router.get('/oc-pdf/:filename', estadoPagoController.verPdfOcCliente);

// 12. Submenú 6 RH: Generación de Anexo de Contrato de Trabajo (Cambio de Obra) y Biblioteca de Persona (REQ-1094)
router.get('/anexos-contrato', estadoPagoController.listarAnexosContratoRH);
router.post('/anexos-contrato', estadoPagoController.generarAnexoContratoRH);
router.delete('/anexos-contrato/:id_cert', estadoPagoController.eliminarAnexoContratoRH);

module.exports = router;
