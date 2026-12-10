/**
 * Servicio SSOT de evaluación del Estándar REF (4 Hitos Obligatorios) y compuerta RBAC
 * para cierre y archivo de procesos en Biblioteca (SPEC-038 §13.4 / REQ-1233).
 *
 * R: Reportes Diarios validados con firma FES Control de Gestión (0 pendientes / 0 en curso / 0 libres)
 * I: ITS concluido y firmado 3 partes (flujo vigente)
 * E: EDP aprobado y firmado 2 partes (Control de Gestión + Contabilidad)
 * F: Factura DTE emitida con saldo pendiente en $0
 */

const YIARA_USER_ID = 65;
const YIARA_EMAILS = new Set([
  'controlflota@arriendosanpablo.cl',
  'ymendoza@arriendosanpablo.cl'
]);

const ROLES_ADMIN = new Set(['ADMIN', 'ADMINISTRADOR', 'GSP_ADMIN']);

/**
 * Determina si el usuario autenticado está autorizado a cerrar y enviar OTs a Biblioteca.
 * Exclusivo para Yiara Mendoza y perfil ADMIN (sin bypass por GSP_PROG genérico ni PMO).
 */
function esUsuarioAutorizadoBiblioteca(usuario) {
  if (!usuario) return false;
  const uid = Number(usuario.id_user || 0);
  const emailLow = String(usuario.email || '').trim().toLowerCase();
  const rolesIds = Array.isArray(usuario.rolesIds)
    ? usuario.rolesIds.map(Number).filter(Boolean)
    : [];
  const rolesNames = Array.isArray(usuario.rolesNames)
    ? usuario.rolesNames.map(r => String(r || '').trim().toUpperCase()).filter(Boolean)
    : [];

  const esAdmin =
    rolesIds.includes(1) ||
    rolesNames.some(r => ROLES_ADMIN.has(r)) ||
    emailLow === 'sgajardoc@gmail.com';

  const esYiara =
    uid === YIARA_USER_ID ||
    YIARA_EMAILS.has(emailLow);

  return Boolean(esAdmin || esYiara);
}

/**
 * Evalúa determinísticamente los 4 pilares del Estándar REF [R][I][E][F].
 */
function evaluarPilaresREF({
  id_proyecto_estado = 0,
  cierre_operativo_cerrado = false,
  es_rental = false,
  reports = [],
  its = null,
  its_pasos_aprobados = null,
  edps = [],
  dtes = []
} = {}) {
  const estadoItsUpper = String(its?.estado_its || '').trim().toUpperCase();
  const opCerrada = Boolean(
    Number(id_proyecto_estado || 0) >= 6 ||
    estadoItsUpper === 'CONCLUIDO' ||
    cierre_operativo_cerrado === true
  );

  // Filtrar reportes comerciales (excluir internos y anulados)
  const repsComerciales = (reports || []).filter(r =>
    !r.es_reporte_interno &&
    String(r.estado_reporte || '').toUpperCase() !== 'ANULADO'
  );

  const repsEnCurso = repsComerciales.filter(r =>
    String(r.estado_reporte || '').toUpperCase() === 'JORNADA_EN_CURSO' ||
    String(r.estado_jornada || '').toUpperCase() === 'JORNADA_EN_CURSO'
  );

  const repsCerrados = repsComerciales.filter(r =>
    String(r.estado_reporte || '').toUpperCase() !== 'JORNADA_EN_CURSO' &&
    String(r.estado_jornada || '').toUpperCase() !== 'JORNADA_EN_CURSO'
  );

  const repsValidadosFes = repsCerrados.filter(r =>
    String(r.estado_reporte || '').toUpperCase() === 'VALIDADO_ANALISTA' &&
    Boolean(String(r.codigo_validacion_fes || '').trim())
  );

  const repsPendientesValidar = repsCerrados.filter(r =>
    String(r.estado_reporte || '').toUpperCase() !== 'VALIDADO_ANALISTA' ||
    !Boolean(String(r.codigo_validacion_fes || '').trim())
  );

  const repsLibresSinEdp = repsCerrados.filter(r => !r.id_edp);

  // EDPs activos de cobro
  const edpsActivos = (edps || []).filter(e => {
    const est = String(e.estado_edp || '').toUpperCase();
    const nat = String(e.naturaleza_edp || 'DE_COBRO').toUpperCase();
    return !['ANULADO', 'EMITIDO_INFORMATIVO'].includes(est) && nat === 'DE_COBRO';
  });

  const todosCerradoInterno =
    edpsActivos.length > 0 &&
    edpsActivos.every(e => String(e.estado_edp || '').toUpperCase() === 'CERRADO_INTERNO');

  // 1. Pilar R (Reports Diarios validados con firma FES Control de Gestión)
  const reportsOk = Boolean(
    opCerrada &&
    repsEnCurso.length === 0 &&
    repsPendientesValidar.length === 0 &&
    (es_rental || todosCerradoInterno || (repsValidadosFes.length > 0 && repsLibresSinEdp.length === 0))
  );

  // 2. Pilar I (ITS concluido y firmado 3 partes)
  const itsFirmado3Partes = its_pasos_aprobados !== null && its_pasos_aprobados !== undefined
    ? Number(its_pasos_aprobados) >= 3
    : Boolean(
        (its?.id_user_elaborado && its?.id_user_aprobado && its?.id_user_recibido) ||
        its?.codigo_validacion_fes
      );
  const itsOk = Boolean(estadoItsUpper === 'CONCLUIDO' && itsFirmado3Partes);

  // 3. Pilar E (EDP aprobado y firmado 2 partes: Control de Gestión + Contabilidad)
  const edpOk = Boolean(
    edpsActivos.length > 0 &&
    edpsActivos.every(e => !['BORRADOR', 'OBSERVADO_CONTABILIDAD', 'DEVUELTO_CONTABILIDAD'].includes(String(e.estado_edp || '').toUpperCase())) &&
    edpsActivos.every(e =>
      String(e.estado_edp || '').toUpperCase() === 'CERRADO_INTERNO' ||
      (
        Boolean(e.id_user_firma_1 || e.firma_1_analista) &&
        Boolean(e.id_user_firma_2 || e.firma_2_contabilidad)
      )
    )
  );

  // 4. Pilar F (Factura DTE emitida y saldo en $0)
  const dtesPorEdp = new Map();
  for (const d of (dtes || [])) {
    const eid = Number(d.id_edp || 0);
    if (!eid) continue;
    dtesPorEdp.set(eid, (dtesPorEdp.get(eid) || 0) + Math.round(Number(d.monto_neto || 0)));
  }

  const edpsCobro = edpsActivos.filter(e => String(e.estado_edp || '').toUpperCase() !== 'CERRADO_INTERNO');
  const tieneFacturacionParcial = edpsCobro.some(e => String(e.estado_edp || '').toUpperCase() === 'FACTURACION_PARCIAL');
  const sumaEdpsNeto = edpsCobro.reduce((acc, e) => acc + Math.round(Number(e.monto_neto || 0)), 0);
  const sumaDtesNeto = edpsCobro.reduce((acc, e) => {
    const dteEdp = dtesPorEdp.has(Number(e.id_edp)) ? dtesPorEdp.get(Number(e.id_edp)) : Math.round(Number(e.suma_dte ?? e.monto_facturado_edp ?? 0));
    if (dteEdp > 0) return acc + dteEdp;
    if (e.folio_factura_erp && e.folio_factura_erp !== 'SERVICIO INTERNO' && String(e.estado_edp || '').toUpperCase() === 'FACTURADO_CONFORME') {
      return acc + Math.round(Number(e.monto_neto || 0));
    }
    return acc;
  }, 0);
  const tieneAlgunDte = (dtes || []).length > 0 || edpsCobro.some(e =>
    Number(e.cnt_dte || e.facturas_count || 0) > 0 ||
    (Boolean(e.folio_factura_erp) && e.folio_factura_erp !== 'SERVICIO INTERNO' && String(e.estado_edp || '').toUpperCase() === 'FACTURADO_CONFORME')
  );
  const saldoPendiente = Math.max(0, sumaEdpsNeto - sumaDtesNeto);
  const facturaOk = Boolean(
    todosCerradoInterno ||
    (edpsCobro.length > 0 && !tieneFacturacionParcial && tieneAlgunDte && saldoPendiente <= 0)
  );

  const totalCumplidos = [reportsOk, itsOk, edpOk, facturaOk].filter(Boolean).length;
  const faltantes = [];
  if (!reportsOk) {
    if (!opCerrada) faltantes.push('Operación sin cierre operativo / Estado < 6');
    else if (repsEnCurso.length > 0) faltantes.push(`${repsEnCurso.length} jornada(s) en curso sin cierre`);
    else if (repsPendientesValidar.length > 0) faltantes.push(`${repsPendientesValidar.length} report(s) pendientes de validación FES`);
    else faltantes.push('Reportes Diarios validados FES y asociados a EDP');
  }
  if (!itsOk) faltantes.push('ITS concluido y firmado (3 partes FES)');
  if (!edpOk) faltantes.push('EDP aprobado con 2 firmas FES (Control de Gestión + Contabilidad)');
  if (!facturaOk) faltantes.push('Factura DTE emitida con saldo pendiente en $0');

  return {
    reports_ok: reportsOk,
    its_ok: itsOk,
    edp_ok: edpOk,
    factura_ok: facturaOk,
    total_cumplidos: totalCumplidos,
    listo_archivar: totalCumplidos === 4,
    faltantes,
    detalle: {
      op_cerrada: opCerrada,
      en_curso_count: repsEnCurso.length,
      pendientes_validar_count: repsPendientesValidar.length,
      validados_fes_count: repsValidadosFes.length,
      libres_sin_edp_count: repsLibresSinEdp.length,
      its_concluido: estadoItsUpper === 'CONCLUIDO',
      its_firmado_3_partes: itsFirmado3Partes,
      saldo_pendiente_facturar: saldoPendiente
    }
  };
}

module.exports = {
  YIARA_USER_ID,
  YIARA_EMAILS,
  esUsuarioAutorizadoBiblioteca,
  evaluarPilaresREF
};
