const inventarioModel = require('../models/inventarioModel');
const pool = require('../config/postgresPool');
const { verificarUsuarioJwtRequest } = require('../middleware/authMiddleware');

const ROLES_AUTORIZADOS_REBAJA_SIN_OT = new Set(['GSP_BODEGA', 'ADMIN', 'ADMINISTRADOR']);
const CATEGORIAS_CONSUMO_VALIDAS = new Set(['INSUMO_LIMPIEZA', 'EPP_TRANSITORIO']);

function contieneBase64Prohibido(obj) {
  if (!obj) return false;
  if (typeof obj === 'string') {
    return /data:[a-zA-Z0-9.+\-\/]+;base64,/i.test(obj);
  }
  if (Array.isArray(obj)) {
    return obj.some(item => contieneBase64Prohibido(item));
  }
  if (typeof obj === 'object') {
    return Object.values(obj).some(val => contieneBase64Prohibido(val));
  }
  return false;
}

class InventarioController {
  _getEmpresaId(req) {
    const emp = parseInt(req.user?.id_empresa || req.query.id_empresa || req.query._id_empresa || req.body?.id_empresa || 0, 10);
    return emp > 0 ? emp : 9;
  }

  _getUserId(req) {
    return req.user?.id_user || 1;
  }

  async _autorizarRebajaSinOt(req, res) {
    const userJwt = await verificarUsuarioJwtRequest(req, pool);
    if (!userJwt) {
      res.status(401).json({
        success: false,
        code: (req && req._jwtAuthError) || 'NO_AUTENTICADO',
        error: 'Sesión no válida o expirada. Inicie sesión nuevamente para operar Rebaja sin OT.'
      });
      return null;
    }
    const roles = Array.isArray(userJwt.rolesNames) ? userJwt.rolesNames : [];
    const autorizado = roles.some(r => ROLES_AUTORIZADOS_REBAJA_SIN_OT.has(String(r || '').trim().toUpperCase()));
    if (!autorizado) {
      res.status(403).json({
        success: false,
        code: 'ROL_NO_AUTORIZADO',
        error: 'Acceso denegado: la Rebaja Autónoma sin OT está permitida únicamente para los roles GSP_BODEGA, ADMIN y ADMINISTRADOR.'
      });
      return null;
    }
    return userJwt;
  }

  // =========================================================================
  // 1. BODEGAS & UBICACIONES
  // =========================================================================

  async getBodegas(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const bodegas = await inventarioModel.getBodegas(empresaId);
      return res.status(200).json({ success: true, count: bodegas.length, data: bodegas });
    } catch (err) {
      console.error('Error en InventarioController.getBodegas:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  async getUbicaciones(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const idBodega = req.query.id_bodega ? parseInt(req.query.id_bodega, 10) : null;
      const ubicaciones = await inventarioModel.getUbicaciones(idBodega, empresaId);
      return res.status(200).json({ success: true, count: ubicaciones.length, data: ubicaciones });
    } catch (err) {
      console.error('Error en InventarioController.getUbicaciones:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // =========================================================================
  // 2. CATÁLOGO DE PRODUCTOS
  // =========================================================================

  async getProductos(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const filtros = {
        search: req.query.search,
        familia: req.query.familia,
        impacto: req.query.impacto,
        estado: req.query.estado
      };
      const productos = await inventarioModel.getProductos(empresaId, filtros);
      return res.status(200).json({ success: true, count: productos.length, data: productos });
    } catch (err) {
      console.error('Error en InventarioController.getProductos:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  async getProductoById(req, res) {
    try {
      const { id } = req.params;
      const empresaId = this._getEmpresaId(req);
      const producto = await inventarioModel.getProductoById(id, empresaId);
      if (!producto) {
        return res.status(404).json({ success: false, error: 'Producto no encontrado' });
      }
      return res.status(200).json({ success: true, data: producto });
    } catch (err) {
      console.error('Error en InventarioController.getProductoById:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  async createProducto(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const data = req.body;
      if (!data.nombre) {
        return res.status(400).json({ success: false, error: 'El nombre del producto es obligatorio.' });
      }
      const userId = this._getUserId(req);
      const nuevoProducto = await inventarioModel.createProducto(empresaId, data, userId);
      return res.status(201).json({ success: true, data: nuevoProducto });
    } catch (err) {
      console.error('Error en InventarioController.createProducto:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // =========================================================================
  // 3. EXISTENCIAS & ALERTAS
  // =========================================================================

  async getExistencias(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const filtros = {
        estado_stock: req.query.estado_stock,
        id_bodega: req.query.id_bodega,
        id_producto: req.query.id_producto,
        solo_con_stock: req.query.solo_con_stock
      };
      const existencias = await inventarioModel.getExistencias(empresaId, filtros);
      return res.status(200).json({ success: true, count: existencias.length, data: existencias });
    } catch (err) {
      console.error('Error en InventarioController.getExistencias:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  async getAlertasReposicion(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const alertas = await inventarioModel.getAlertasReposicion(empresaId);
      return res.status(200).json({ success: true, count: alertas.length, data: alertas });
    } catch (err) {
      console.error('Error en InventarioController.getAlertasReposicion:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // =========================================================================
  // 4. RECEPCIÓN DE MATERIALES
  // =========================================================================

  async crearRecepcion(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const userId = this._getUserId(req);
      const data = req.body;

      if (!Array.isArray(data.lineas) || data.lineas.length === 0) {
        if (data.id_producto && (data.cantidad || data.cantidad_recibida)) {
          data.lineas = [{
            id_producto: parseInt(data.id_producto, 10),
            cantidad_recibida: Number(data.cantidad || data.cantidad_recibida),
            costo_unitario_moneda: Number(data.costo || data.costo_unitario_moneda || 0),
            id_ubicacion_destino: parseInt(data.id_ubicacion || data.id_ubicacion_destino || 1, 10),
            lote_texto: data.lote || data.lote_texto || null,
            serie_texto: data.serie || data.serie_texto || null
          }];
          if (!data.documento_referencia && data.oc) {
            data.documento_referencia = data.oc;
          }
        } else {
          return res.status(400).json({ success: false, error: 'Debe incluir al menos una línea de recepción.' });
        }
      }

      const recepcion = await inventarioModel.crearRecepcion(empresaId, userId, data);
      return res.status(201).json({ success: true, data: recepcion });
    } catch (err) {
      console.error('Error en InventarioController.crearRecepcion:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // =========================================================================
  // 5. DESPACHO A OT Y DEVOLUCIONES
  // =========================================================================

  async despacharLineaOt(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const userId = this._getUserId(req);
      const data = req.body;

      if (!data.id_ot_repuesto) {
        return res.status(400).json({ success: false, error: 'Parámetro id_ot_repuesto requerido.' });
      }
      if (!data.id_ubicacion) {
        return res.status(400).json({ success: false, error: 'Debe seleccionar un casillero/ubicación de pañol.' });
      }

      const result = await inventarioModel.despacharLineaOt(empresaId, userId, data);
      return res.status(200).json({ 
        success: true, 
        data: result, 
        message: 'Repuesto despachado exitosamente e imputado a la OT' 
      });
    } catch (err) {
      console.error('Error en InventarioController.despacharLineaOt:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  async despacharOt(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const userId = this._getUserId(req);
      const data = req.body;

      // Normalizar datos si vienen de UI simplificada
      if (!data.id_ot && data.folio_ot) {
        data.id_ot = parseInt(String(data.folio_ot).replace(/\D/g, '') || 1, 10);
      }
      if (!data.id_ubicacion) data.id_ubicacion = 1;
      if (!data.cantidad) data.cantidad = 1;

      if (!data.id_ot || !data.id_producto) {
        return res.status(400).json({ 
          success: false, 
          error: 'Parámetros incompletos (requiere id_ot e id_producto).' 
        });
      }

      const result = await inventarioModel.despacharOt(empresaId, userId, data);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      console.error('Error en InventarioController.despacharOt:', err);
      const status = err.message.includes('STOCK_INSUFICIENTE') ? 422 : 500;
      return res.status(status).json({ success: false, error: err.message });
    }
  }

  async devolverOt(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const userId = this._getUserId(req);
      const data = req.body;

      if (!data.id_ot_repuesto || !data.id_ubicacion_destino || !data.cantidad_devolver) {
        return res.status(400).json({ 
          success: false, 
          error: 'Parámetros incompletos (requiere id_ot_repuesto, id_ubicacion_destino, cantidad_devolver).' 
        });
      }

      const result = await inventarioModel.devolverOt(empresaId, userId, data);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      console.error('Error en InventarioController.devolverOt:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  async getConsumosOt(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const consumos = await inventarioModel.getConsumosOt(empresaId);
      return res.status(200).json({ success: true, data: consumos });
    } catch (err) {
      console.error('Error en InventarioController.getConsumosOt:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // =========================================================================
  // 5.1. REBAJA AUTÓNOMA SIN OT (SPEC-017 §5 / REQ-1265)
  // =========================================================================

  async getRebajasSinOt(req, res) {
    try {
      const userJwt = await this._autorizarRebajaSinOt(req, res);
      if (!userJwt) return;
      const empresaId = this._getEmpresaId(req);
      const filtros = {
        q: req.query.q,
        categoria_consumo: req.query.categoria_consumo,
        fecha_desde: req.query.fecha_desde,
        fecha_hasta: req.query.fecha_hasta,
        limit: req.query.limit
      };
      const rows = await inventarioModel.getRebajasSinOt(empresaId, filtros);
      return res.status(200).json({ success: true, count: rows.length, data: rows });
    } catch (err) {
      console.error('Error en InventarioController.getRebajasSinOt:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  async crearRebajaSinOt(req, res) {
    try {
      if (contieneBase64Prohibido(req.body)) {
        return res.status(422).json({
          success: false,
          code: 'BASE64_PROHIBIDO_LG_STORAGE',
          error: 'Prohibido enviar archivos o imágenes en Base64. Suba el respaldo previamente mediante POST /v1/storage/upload.'
        });
      }

      const userJwt = await this._autorizarRebajaSinOt(req, res);
      if (!userJwt) return;

      const body = req.body || {};
      const categoriaGlobal = String(body.categoria_consumo || '').trim().toUpperCase();
      const receptorAreaPersona = String(body.receptor_area_persona || '').trim();
      const autorizadoPorNombre = String(body.autorizado_por_nombre || '').trim();
      const autorizadoPorCorreo = body.autorizado_por_correo ? String(body.autorizado_por_correo).trim() : '';
      const fechaAutorizacion = body.fecha_autorizacion ? String(body.fecha_autorizacion).trim() : null;
      const observaciones = String(body.observaciones || '').trim();
      const rawDocId = body.id_doc_autorizacion;
      const idDocAutorizacion = (rawDocId !== undefined && rawDocId !== null && String(rawDocId).trim() !== '')
        ? parseInt(rawDocId, 10)
        : null;

      // Normalizar payload batch (lineas[]) o unitario legacy ({ id_producto, id_ubicacion, cantidad })
      let rawLineas = [];
      if (Array.isArray(body.lineas)) {
        rawLineas = body.lineas;
      } else if (body.id_producto !== undefined || body.id_ubicacion !== undefined || body.cantidad !== undefined) {
        rawLineas = [{
          id_producto: body.id_producto,
          id_ubicacion: body.id_ubicacion,
          cantidad: body.cantidad,
          categoria_consumo: categoriaGlobal
        }];
      }

      if (!rawLineas.length) {
        return res.status(422).json({ success: false, code: 'LINEAS_OBLIGATORIAS', error: 'Debe agregar al menos un producto/SKU para rebajar.' });
      }
      if (rawLineas.length > 50) {
        return res.status(422).json({ success: false, code: 'MAX_LINEAS_EXCEDIDO', error: 'Máximo 50 ítems por operación de Rebaja sin OT.' });
      }

      const lineasNormalizadas = [];
      const paresVistos = new Set();
      for (let idx = 0; idx < rawLineas.length; idx++) {
        const lin = rawLineas[idx] || {};
        const idProducto = parseInt(lin.id_producto, 10);
        const idUbicacion = parseInt(lin.id_ubicacion, 10);
        const cantidad = Number(lin.cantidad);
        const catLinea = String(lin.categoria_consumo || categoriaGlobal || '').trim().toUpperCase();

        if (!Number.isInteger(idProducto) || idProducto <= 0) {
          return res.status(422).json({ success: false, code: 'ID_PRODUCTO_OBLIGATORIO', error: `Línea #${idx + 1}: debe seleccionar un producto válido.` });
        }
        if (!Number.isInteger(idUbicacion) || idUbicacion <= 0) {
          return res.status(422).json({ success: false, code: 'ID_UBICACION_OBLIGATORIO', error: `Línea #${idx + 1}: debe seleccionar un casillero/ubicación válido.` });
        }
        if (!Number.isFinite(cantidad) || cantidad <= 0) {
          return res.status(422).json({ success: false, code: 'CANTIDAD_INVALIDA', error: `Línea #${idx + 1}: la cantidad a rebajar debe ser mayor a 0.` });
        }
        if (!CATEGORIAS_CONSUMO_VALIDAS.has(catLinea)) {
          return res.status(422).json({ success: false, code: 'CATEGORIA_CONSUMO_INVALIDA', error: `Línea #${idx + 1}: categoría inválida (use INSUMO_LIMPIEZA o EPP_TRANSITORIO).` });
        }
        const pairKey = `${idProducto}:${idUbicacion}`;
        if (paresVistos.has(pairKey)) {
          return res.status(422).json({ success: false, code: 'LINEAS_DUPLICADAS_EN_LOTE', error: 'No puede repetir el mismo producto y casillero dentro del mismo lote; ajuste la cantidad en la línea existente.' });
        }
        paresVistos.add(pairKey);
        lineasNormalizadas.push({
          id_producto: idProducto,
          id_ubicacion: idUbicacion,
          cantidad,
          categoria_consumo: catLinea
        });
      }

      if (receptorAreaPersona.length < 2 || receptorAreaPersona.length > 150) {
        return res.status(422).json({ success: false, code: 'RECEPTOR_OBLIGATORIO', error: 'Debe indicar quién retira o el área destino (2 a 150 caracteres).' });
      }
      if (autorizadoPorNombre.length < 2 || autorizadoPorNombre.length > 150) {
        return res.status(422).json({ success: false, code: 'AUTORIZADO_POR_OBLIGATORIO', error: 'Debe indicar quién autorizó por correo (2 a 150 caracteres).' });
      }
      if (autorizadoPorCorreo && (autorizadoPorCorreo.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(autorizadoPorCorreo))) {
        return res.status(422).json({ success: false, code: 'CORREO_AUTORIZADOR_INVALIDO', error: 'El correo de quien autoriza no tiene un formato válido.' });
      }
      if (fechaAutorizacion && !/^\d{4}-\d{2}-\d{2}$/.test(fechaAutorizacion)) {
        return res.status(422).json({ success: false, code: 'FECHA_AUTORIZACION_INVALIDA', error: 'La fecha de autorización debe tener formato YYYY-MM-DD.' });
      }
      if (observaciones.length < 3) {
        return res.status(422).json({ success: false, code: 'OBSERVACIONES_OBLIGATORIO', error: 'Debe ingresar observaciones o justificación (mínimo 3 caracteres).' });
      }
      if (idDocAutorizacion !== null && (!Number.isInteger(idDocAutorizacion) || idDocAutorizacion <= 0)) {
        return res.status(422).json({ success: false, code: 'ID_DOC_AUTORIZACION_INVALIDO', error: 'El identificador de documento de respaldo debe ser un entero positivo.' });
      }

      const empresaId = this._getEmpresaId(req);
      const result = await inventarioModel.crearRebajaSinOt(empresaId, userJwt.id_user, userJwt.nombre_usuario, {
        lineas: lineasNormalizadas,
        categoria_consumo: categoriaGlobal || lineasNormalizadas[0].categoria_consumo,
        receptor_area_persona: receptorAreaPersona,
        autorizado_por_nombre: autorizadoPorNombre,
        autorizado_por_correo: autorizadoPorCorreo || null,
        fecha_autorizacion: fechaAutorizacion || null,
        observaciones,
        id_doc_autorizacion: idDocAutorizacion
      });

      const nLineas = Number(result.total_lineas || 1);
      return res.status(201).json({
        success: true,
        data: result,
        message: nLineas > 1
          ? `Rebaja autónoma ${result.documento_folio} (${nLineas} ítems) registrada exitosamente.`
          : `Rebaja autónoma ${result.documento_folio} registrada exitosamente.`
      });
    } catch (err) {
      console.error('Error en InventarioController.crearRebajaSinOt:', err);
      const status = err.statusCode || (err.code ? 422 : 500);
      return res.status(status).json({ success: false, code: err.code || null, error: err.message });
    }
  }

  // =========================================================================
  // 6. KARDEX INMUTABLE & REVERSOS
  // =========================================================================

  async getKardexMovimientos(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const filtros = {
        id_producto: req.query.id_producto,
        tipo_movimiento: req.query.tipo_movimiento,
        flujo: req.query.flujo,
        fecha_desde: req.query.fecha_desde,
        fecha_hasta: req.query.fecha_hasta,
        q: req.query.q,
        limit: req.query.limit
      };
      const movimientos = await inventarioModel.getKardexMovimientos(empresaId, filtros);
      return res.status(200).json({ success: true, count: movimientos.length, data: movimientos });
    } catch (err) {
      console.error('Error en InventarioController.getKardexMovimientos:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  async getBajas(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const bajas = await inventarioModel.getBajas(empresaId, req.query || {});
      return res.status(200).json({ success: true, count: bajas.length, data: bajas });
    } catch (err) {
      console.error('Error en InventarioController.getBajas:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  async crearBaja(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const userId = this._getUserId(req);
      const result = await inventarioModel.crearBaja(empresaId, userId, req.body || {});
      return res.status(201).json({ success: true, data: result, message: 'Rebaja de stock registrada con trazabilidad.' });
    } catch (err) {
      console.error('Error en InventarioController.crearBaja:', err);
      const status = err.message && (err.message.includes('STOCK_INSUFICIENTE') || err.message.includes('OBLIGATORIO') || err.message.includes('INVALID')) ? 400 : 500;
      return res.status(status).json({ success: false, error: err.message });
    }
  }

  async reversarMovimiento(req, res) {
    try {
      const { id } = req.params;
      const empresaId = this._getEmpresaId(req);
      const supervisorId = this._getUserId(req);
      const { motivo } = req.body;

      const result = await inventarioModel.reversarMovimiento(id, empresaId, supervisorId, motivo);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      console.error('Error en InventarioController.reversarMovimiento:', err);
      const status = err.message.includes('REVERSO_YA_EJECUTADO') || err.message.includes('STOCK_NEGATIVO') ? 422 : 500;
      return res.status(status).json({ success: false, error: err.message });
    }
  }

  // =========================================================================
  // 7. CONTEOS Y PROCESOS DE INVENTARIO
  // =========================================================================

  async getConteos(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const conteos = await inventarioModel.getConteos(empresaId);
      return res.status(200).json({ success: true, count: conteos.length, data: conteos });
    } catch (err) {
      console.error('Error en InventarioController.getConteos:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  // =========================================================================
  // 8. TRASPASOS & TRASLADOS ENTRE BODEGAS (SPEC-094 / REQ-1066)
  // =========================================================================

  async getTraspasos(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const traspasos = await inventarioModel.getTraspasos(empresaId);
      return res.status(200).json({ success: true, count: traspasos.length, data: traspasos });
    } catch (err) {
      console.error('Error en InventarioController.getTraspasos:', err);
      return res.status(500).json({ success: false, error: err.message });
    }
  }

  async crearTraspaso(req, res) {
    try {
      const empresaId = this._getEmpresaId(req);
      const userId = this._getUserId(req);
      const data = req.body;

      const result = await inventarioModel.crearTraspaso(empresaId, userId, data);
      return res.status(201).json({ success: true, data: result });
    } catch (err) {
      console.error('Error en InventarioController.crearTraspaso:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  async recepcionarTraspaso(req, res) {
    try {
      const { id } = req.params;
      const empresaId = this._getEmpresaId(req);
      const userId = this._getUserId(req);
      const data = req.body;

      const result = await inventarioModel.recepcionarTraspaso(id, empresaId, userId, data);
      return res.status(200).json({ success: true, data: result });
    } catch (err) {
      console.error('Error en InventarioController.recepcionarTraspaso:', err);
      return res.status(400).json({ success: false, error: err.message });
    }
  }
}

module.exports = new InventarioController();
