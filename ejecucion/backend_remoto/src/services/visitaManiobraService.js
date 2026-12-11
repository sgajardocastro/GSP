'use strict';

/**
 * Servicio SSOT de Matriz de Maniobras y Aparejos desde Visitas Técnicas (Template 80)
 * SPEC-016 §32 / SPEC-022 §12 / SPEC-033 §3.6 (REQ-1239)
 * Nota: Cero esquemas hardcodeados en SQL (usa search_path del pool).
 */

const CATALOGO_MAESTRO_APAREJOS = [
  { id: 'estrobos', label: 'Estrobos de Acero', match: (l) => l.includes('ESTROBO') },
  { id: 'eslingas', label: 'Eslingas Sintéticas', match: (l) => l.includes('ESLINGA') },
  { id: 'grilletes', label: 'Grilletes (Lira / Rectos)', match: (l) => l.includes('GRILLETE') },
  { id: 'pulpos_cadena', label: 'Pulpos de Cadena', match: (l) => l.includes('PULPO') },
  { id: 'cadenas', label: 'Cadenas de Izaje', match: (l) => l.includes('CADENA') && !l.includes('PULPO') },
  { id: 'balancines', label: 'Balancines / Vigas', match: (l) => l.includes('BALANCIN') || l.includes('VIGA') },
  { id: 'canastillos', label: 'Canastillo Alza Hombres', match: (l) => l.includes('CANASTILL') || l.includes('CANASTA') },
  { id: 'otros_accesorios', label: 'Otros / Accesorios Especiales', match: (l) => (l.includes('ACCESORIO') || l.includes('OTRO')) && !l.includes('OBSERVACION') && !l.includes('SUELO') }
];

function getInitialImplementos() {
  return CATALOGO_MAESTRO_APAREJOS.map((m) => ({
    id: m.id,
    label: m.label,
    requerido: false,
    detalle: ''
  }));
}

function normText(str) {
  return String(str || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function parseBodyExec(bodyExec) {
  if (!bodyExec) return { segmentos: [] };
  if (typeof bodyExec === 'string') {
    try {
      return JSON.parse(bodyExec) || { segmentos: [] };
    } catch (_) {
      return { segmentos: [] };
    }
  }
  return typeof bodyExec === 'object' ? bodyExec : { segmentos: [] };
}

function getAttrValueRaw(attr) {
  if (!attr || typeof attr !== 'object') return '';
  if (attr.value !== undefined && attr.value !== null && String(attr.value).trim() !== '') {
    return attr.value;
  }
  if (attr.values && attr.values.selected !== undefined && attr.values.selected !== null && String(attr.values.selected).trim() !== '') {
    return attr.values.selected;
  }
  if (attr.default !== undefined && attr.default !== null) {
    if (typeof attr.default === 'object') return attr.default;
    return String(attr.default).trim();
  }
  return '';
}

function formatStr(val) {
  if (val === undefined || val === null) return '';
  if (typeof val === 'object') return '';
  return String(val).trim();
}

function parseAparejosDesdeBody(bodyExec) {
  const result = getInitialImplementos();
  const body = parseBodyExec(bodyExec);
  const segs = Array.isArray(body.segmentos) ? body.segmentos : [];

  for (const seg of segs) {
    const attrs = Array.isArray(seg.attributes) ? seg.attributes : [];
    for (let i = 0; i < attrs.length; i++) {
      const attr = attrs[i];
      const labelStr = normText(attr.label || attr.values?.quest || '');
      if (!labelStr) continue;

      const masterItem = CATALOGO_MAESTRO_APAREJOS.find((m) => m.match(labelStr));
      if (!masterItem) continue;

      const target = result.find((r) => r.id === masterItem.id);
      if (!target) continue;

      let valStr = formatStr(getAttrValueRaw(attr));

      // Retrocompatibilidad para surveys de 9 segmentos con photoCheck + textField en i+1
      if ((attr.type === 'photoCheck' || attr.type === 'comboBox') && i + 1 < attrs.length && attrs[i + 1].type === 'textField') {
        const nextStr = formatStr(getAttrValueRaw(attrs[i + 1]));
        if (nextStr) valStr = nextStr;
      }

      const upper = valStr.toUpperCase();
      const isReq = valStr !== '' && valStr !== '0' && upper !== 'NO' && upper !== 'NULL' && upper !== 'FALSE';
      if (isReq) {
        target.requerido = true;
        target.detalle = upper === 'SI' ? 'Requerido en Visita' : valStr;
      }
    }
  }

  return result;
}

function contarRespuestasTecnicasSurvey(bodyExec) {
  const body = parseBodyExec(bodyExec);
  const segs = Array.isArray(body.segmentos) ? body.segmentos : [];
  let count = 0;
  for (const seg of segs) {
    const segNorm = normText(seg.label);
    if (segNorm.includes('DATOS GENERALES')) continue;
    const attrs = Array.isArray(seg.attributes) ? seg.attributes : [];
    for (const attr of attrs) {
      if (attr.type === 'photoCapture' || attr.type === 'signature' || attr.type === 'labelLine' || attr.type === 'geoLocation') continue;
      const val = formatStr(getAttrValueRaw(attr));
      if (val !== '') count++;
    }
  }
  return count;
}

function extraerMatrizManiobraDesdeSurvey(surveyRow) {
  if (!surveyRow) return null;
  const body = parseBodyExec(surveyRow.body_exec);
  const segs = Array.isArray(body.segmentos) ? body.segmentos : [];

  const aparejos = parseAparejosDesdeBody(body);

  const matrix = {
    meta: {
      id_survey: surveyRow.id_survey,
      id_proyecto: surveyRow.id_proyecto,
      estado_srv: surveyRow.estado_srv || 'PLANIFICADO',
      fecha_plan_ini: surveyRow.fecha_plan_ini || null,
      fecha_real_fin: surveyRow.fecha_real_fin || null,
      tecnico_nombre: surveyRow.tecnico_nombre || 'Sin Asignar',
      id_doc: surveyRow.id_doc || null,
      respuestas_tecnicas: contarRespuestasTecnicasSurvey(body)
    },
    equipo_y_dotacion: {
      equipo_sugerido: '',
      requiere_rigger: '',
      rigger_obs: ''
    },
    izaje_y_carga: {
      tipo_carga: '',
      peso_carga: '',
      volumen_carga: '',
      dimensiones: { alto: '', ancho: '', largo: '' },
      radio_min: '',
      radio_max: '',
      altura_trabajo: '',
      tomas_izaje: '',
      estado_tomas: '',
      forma_tomar_carga: '',
      puntos_amarre: '',
      tipo_maniobra: '',
      es_tandem: '',
      radios_min_gruas: '',
      radios_max_gruas: '',
      croquis_radio_trabajo: '',
      croquis_largo_y_alto: ''
    },
    terreno_y_entorno: {
      espacio_suficiente: '',
      condiciones_favorables: '',
      tipo_suelo: '',
      otro_tipo_suelo: '',
      tuberias_subterraneas: '',
      bases_estabilizadoras_ok: '',
      tendido_electrico_radio: '',
      iluminacion_ok: '',
      obstaculos_vegetacion: '',
      obstaculos_visibilidad: '',
      clima_condicionante: '',
      observaciones_entorno: []
    },
    ruta_y_accesos: {
      desde: '',
      hasta: '',
      romanas: '',
      cuestas: '',
      asfalto: '',
      asfalto_km: '',
      ripio: '',
      ripio_km: '',
      puentes_madera: '',
      cant_puentes: '',
      dimensiones_puente: '',
      material_vigas: '',
      ramas_arboles: '',
      cables_bajos: '',
      camino_forestal: '',
      macrozona_sur: '',
      zona_roja: '',
      acceso_bueno: '',
      requiere_mejoramiento: ''
    },
    aparejos,
    observaciones_aparejos: '',
    recomendaciones_pactos: '',
    comentarios_coordinador: '',
    tiene_datos_maniobra: false
  };

  for (const seg of segs) {
    const segLabel = normText(seg.label);
    const attrs = Array.isArray(seg.attributes) ? seg.attributes : [];

    for (const attr of attrs) {
      if (attr.type === 'photoCapture' || attr.type === 'signature' || attr.type === 'labelLine') continue;
      const lbl = normText(attr.label || attr.values?.quest || '');
      if (!lbl) continue;
      const val = formatStr(getAttrValueRaw(attr));
      const obs = formatStr(attr.obs);

      if (val === '' && obs === '') continue;

      if (lbl.includes('COMENTARIOS DEL COORDINADOR') || lbl.includes('INSTRUCCIONES DEL COORDINADOR')) {
        if (!matrix.comentarios_coordinador) matrix.comentarios_coordinador = val;
        continue;
      }

      if (lbl === 'EQUIPO A DEFINIR' || lbl.includes('EQUIPO A DEFINIR') || lbl.includes('EQUIPO SUGERIDO')) {
        matrix.equipo_y_dotacion.equipo_sugerido = val;
      } else if (lbl.includes('REQUIERE DE UN RIGGER') || lbl === 'REQUIERE RIGGER') {
        matrix.equipo_y_dotacion.requiere_rigger = val;
        if (obs) matrix.equipo_y_dotacion.rigger_obs = obs;
      } else if (lbl === 'TIPO DE CARGA') {
        matrix.izaje_y_carga.tipo_carga = val;
      } else if (lbl === 'PESO DE LA CARGA' || lbl.includes('PESO DE LA CARGA')) {
        matrix.izaje_y_carga.peso_carga = val;
      } else if (lbl === 'VOLUMEN DE CARGA') {
        matrix.izaje_y_carga.volumen_carga = val;
      } else if (lbl === 'ALTO (CARGA)') {
        matrix.izaje_y_carga.dimensiones.alto = val;
      } else if (lbl === 'ANCHO (CARGA)') {
        matrix.izaje_y_carga.dimensiones.ancho = val;
      } else if (lbl === 'LARGO (CARGA)') {
        matrix.izaje_y_carga.dimensiones.largo = val;
      } else if (lbl.includes('RADIO MINIMO DE TRABAJO')) {
        matrix.izaje_y_carga.radio_min = val;
      } else if (lbl.includes('RADIO MAXIMO DE TRABAJO')) {
        matrix.izaje_y_carga.radio_max = val;
      } else if (lbl.includes('ALTURA DE TRABAJO')) {
        matrix.izaje_y_carga.altura_trabajo = val;
      } else if (lbl.includes('CARGA CUENTA CON TOMAS DE IZAJE')) {
        matrix.izaje_y_carga.tomas_izaje = val;
      } else if (lbl.includes('ESTADO DE TOMAS DE IZAJE')) {
        matrix.izaje_y_carga.estado_tomas = val;
      } else if (lbl.includes('FORMA EN LA QUE SE TOMARA LA CARGA')) {
        matrix.izaje_y_carga.forma_tomar_carga = val;
      } else if (lbl === 'PUNTOS DE AMARRE') {
        matrix.izaje_y_carga.puntos_amarre = val;
      } else if (lbl.includes('TIPO DE MANIOBRA DE IZAJE')) {
        matrix.izaje_y_carga.tipo_maniobra = val;
      } else if (lbl.includes('MANIOBRA TANDEM')) {
        matrix.izaje_y_carga.es_tandem = val;
      } else if (lbl.includes('RADIOS MINIMOS DE CADA GRUA')) {
        matrix.izaje_y_carga.radios_min_gruas = val;
      } else if (lbl.includes('RADIOS MAXIMOS DE CADA GRUA')) {
        matrix.izaje_y_carga.radios_max_gruas = val;
      } else if (lbl === 'RADIO DE TRABAJO') {
        matrix.izaje_y_carga.croquis_radio_trabajo = val;
      } else if (lbl === 'LARGO Y ALTO') {
        matrix.izaje_y_carga.croquis_largo_y_alto = val;
      } else if (lbl.includes('ESPACIO SUFICIENTE')) {
        matrix.terreno_y_entorno.espacio_suficiente = val;
        if (obs) matrix.terreno_y_entorno.observaciones_entorno.push(`Espacio: ${obs}`);
      } else if (lbl.includes('CONDICIONES DEL TERRENO')) {
        matrix.terreno_y_entorno.condiciones_favorables = val;
        if (obs) matrix.terreno_y_entorno.observaciones_entorno.push(`Terreno: ${obs}`);
      } else if (lbl.includes('TIPO DE SUELO SE POSICIONARA')) {
        matrix.terreno_y_entorno.tipo_suelo = val;
      } else if (lbl.includes('OTRO TIPO DE SUELO')) {
        matrix.terreno_y_entorno.otro_tipo_suelo = val;
      } else if (lbl.includes('TUBERIAS SUBTERRANEAS')) {
        matrix.terreno_y_entorno.tuberias_subterraneas = val;
        if (obs) matrix.terreno_y_entorno.observaciones_entorno.push(`Tuberías: ${obs}`);
      } else if (lbl.includes('BASES ESTABILIZADORAS ESTANDAR')) {
        matrix.terreno_y_entorno.bases_estabilizadoras_ok = val;
        if (obs) matrix.terreno_y_entorno.observaciones_entorno.push(`Bases estabilizadoras: ${obs}`);
      } else if (lbl.includes('TENDIDO ELECTRICO EN EL RADIO')) {
        matrix.terreno_y_entorno.tendido_electrico_radio = val;
        if (obs) matrix.terreno_y_entorno.observaciones_entorno.push(`Tendido eléctrico: ${obs}`);
      } else if (lbl.includes('ILUMINACION SUFICIENTE')) {
        matrix.terreno_y_entorno.iluminacion_ok = val;
      } else if (lbl.includes('VEGETACION')) {
        matrix.terreno_y_entorno.obstaculos_vegetacion = val;
      } else if (lbl.includes('DIFICULTEN LA VISIBILIDAD')) {
        matrix.terreno_y_entorno.obstaculos_visibilidad = val;
      } else if (lbl.includes('CONDICIONANTE EL CLIMA')) {
        matrix.terreno_y_entorno.clima_condicionante = val;
      } else if (lbl.includes('RUTA VISITA A TERRENO (DESDE)')) {
        matrix.ruta_y_accesos.desde = val;
      } else if (lbl.includes('RUTA VISITA A TERRENO (HASTA)')) {
        matrix.ruta_y_accesos.hasta = val;
      } else if (lbl.includes('ROMANAS EN EL TRAYECTO')) {
        matrix.ruta_y_accesos.romanas = val;
      } else if (lbl.includes('CUESTAS PRONUNCIADAS')) {
        matrix.ruta_y_accesos.cuestas = val;
      } else if (lbl === 'ASFALTO') {
        matrix.ruta_y_accesos.asfalto = val;
      } else if (lbl.includes('CANTIDAD KILOMETROS (ASFALTO)')) {
        matrix.ruta_y_accesos.asfalto_km = val;
      } else if (lbl === 'RIPIO') {
        matrix.ruta_y_accesos.ripio = val;
      } else if (lbl.includes('CANTIDAD KILOMETROS (RIPIO)')) {
        matrix.ruta_y_accesos.ripio_km = val;
      } else if (lbl.includes('EXISTEN PUENTES DE MADERA')) {
        matrix.ruta_y_accesos.puentes_madera = val;
      } else if (lbl.includes('CANTIDAD DE PUENTES DE MADERA')) {
        matrix.ruta_y_accesos.cant_puentes = val;
      } else if (lbl === 'DIMENSIONES' && segLabel.includes('RUTA')) {
        matrix.ruta_y_accesos.dimensiones_puente = val;
      } else if (lbl.includes('MATERIAL DE VIGAS')) {
        matrix.ruta_y_accesos.material_vigas = val;
      } else if (lbl.includes('RAMAS DE ARBOLES')) {
        matrix.ruta_y_accesos.ramas_arboles = val;
      } else if (lbl.includes('CABLES DE TENDIDO ELECTRICO BAJO')) {
        matrix.ruta_y_accesos.cables_bajos = val;
      } else if (lbl === 'CAMINO FORESTAL') {
        matrix.ruta_y_accesos.camino_forestal = val;
      } else if (lbl.includes('MACROZONA SUR')) {
        matrix.ruta_y_accesos.macrozona_sur = val;
      } else if (lbl === 'ZONA ROJA') {
        matrix.ruta_y_accesos.zona_roja = val;
      } else if (lbl.includes('SUPERFICIE DE ACCESO')) {
        matrix.ruta_y_accesos.acceso_bueno = val;
      } else if (lbl.includes('MEJORAMIENTO O REFUERZO PARA LOS ACCESOS')) {
        matrix.ruta_y_accesos.requiere_mejoramiento = val;
      } else if (lbl.includes('OBSERVACIONES GENERALES DE APAREJOS') || (lbl.includes('OBSERVACION') && (lbl.includes('APAREJO') || lbl.includes('IZAJE')))) {
        matrix.observaciones_aparejos = val;
      } else if (lbl.includes('RECOMENDACION Y PACTOS') || (segLabel.includes('RECOMENDACION') && lbl.includes('RECOMENDACION'))) {
        matrix.recomendaciones_pactos = val;
      }
    }
  }

  const hayAparejos = aparejos.some((a) => a.requerido || (a.detalle && a.detalle.trim() !== ''));
  matrix.tiene_datos_maniobra = Boolean(
    hayAparejos ||
    matrix.meta.respuestas_tecnicas > 0 ||
    matrix.equipo_y_dotacion.equipo_sugerido ||
    matrix.izaje_y_carga.tipo_carga ||
    matrix.izaje_y_carga.peso_carga ||
    matrix.recomendaciones_pactos ||
    matrix.observaciones_aparejos
  );

  return matrix;
}

function getPesoEstadoVisita(estadoSrv) {
  const est = normText(estadoSrv);
  if (est === 'APROBADO') return 4;
  if (est === 'VERIFICACION') return 3;
  if (est === 'EN PROCESO' || est === 'EN EJECUCION') return 2;
  return 1;
}

function seleccionarVisitaTecnicaCanon(visitas) {
  if (!Array.isArray(visitas) || visitas.length === 0) return null;
  const rankeadas = visitas.map((v) => ({
    visita: v,
    respTec: contarRespuestasTecnicasSurvey(v.body_exec),
    estadoRank: getPesoEstadoVisita(v.estado_srv),
    idNum: Number(v.id_survey) || 0
  }));

  rankeadas.sort((a, b) => {
    const aConDatos = a.respTec > 0 ? 1 : 0;
    const bConDatos = b.respTec > 0 ? 1 : 0;
    if (bConDatos !== aConDatos) return bConDatos - aConDatos;
    if (b.estadoRank !== a.estadoRank) return b.estadoRank - a.estadoRank;
    if (b.respTec !== a.respTec) return b.respTec - a.respTec;
    return b.idNum - a.idNum;
  });

  return rankeadas[0].visita;
}

async function obtenerMatrizManiobraProyecto(poolOrClient, id_proyecto) {
  const idProy = Number(id_proyecto);
  if (!Number.isFinite(idProy) || idProy <= 0) {
    return { total_visitas: 0, visita_canonica: null, matriz: null };
  }

  const res = await poolOrClient.query(`
    SELECT
      s.id_survey,
      s.id_proyecto,
      s.id_user,
      s.estado_srv,
      s.fecha_plan_ini,
      s.fecha_real_fin,
      s.body_exec,
      fl.name_doc_interno AS id_doc,
      COALESCE(NULLIF(TRIM(COALESCE(u.name_frst, '') || ' ' || COALESCE(u.apellido_pat, '')), ''), NULLIF(u.email, ''), 'Sin Asignar') AS tecnico_nombre
    FROM tsrv_survey s
    LEFT JOIN tsrv_templates t ON s.id_template = t.id_template
    LEFT JOIN tsec_users u ON s.id_user = u.id_user
    LEFT JOIN vw_flow_last_doc d ON s.id_flow = d.id_flow
    LEFT JOIN tfmg_file fl ON d.max_id_doc = fl.id_doc
    WHERE s.id_proyecto = $1
      AND (s.id_template = 80 OR t.name_template_srv ILIKE '%visita%' OR t.name_template_srv ILIKE '%terreno%')
    ORDER BY s.id_survey DESC
  `, [idProy]);

  if (!res.rows || res.rows.length === 0) {
    return { total_visitas: 0, visita_canonica: null, matriz: null };
  }

  const canon = seleccionarVisitaTecnicaCanon(res.rows);
  const matriz = extraerMatrizManiobraDesdeSurvey(canon);

  return {
    total_visitas: res.rows.length,
    visita_canonica: canon ? {
      id_survey: canon.id_survey,
      estado_srv: canon.estado_srv || 'PLANIFICADO',
      fecha_plan_ini: canon.fecha_plan_ini,
      fecha_real_fin: canon.fecha_real_fin,
      tecnico_nombre: canon.tecnico_nombre,
      id_doc: canon.id_doc || null
    } : null,
    matriz
  };
}

module.exports = {
  CATALOGO_MAESTRO_APAREJOS,
  getInitialImplementos,
  parseAparejosDesdeBody,
  contarRespuestasTecnicasSurvey,
  extraerMatrizManiobraDesdeSurvey,
  seleccionarVisitaTecnicaCanon,
  obtenerMatrizManiobraProyecto
};
