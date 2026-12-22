const pool = require('../config/postgresPool');

class InventarioModel {
  constructor() {
    this.pool = pool;
  }

  // =========================================================================
  // 1. BODEGAS & UBICACIONES
  // =========================================================================

  async getBodegas(empresaId = 9) {
    const query = `
      SELECT 
        b.id_bodega AS id,
        b.id_empresa,
        b.id_sucursal,
        b.nombre,
        b.tipo_bodega,
        b.consolida_stock,
        b.estado,
        b.created_at,
        COUNT(u.id_ubicacion)::int AS total_ubicaciones
      FROM tinv_bodega b
      LEFT JOIN tinv_ubicacion u ON b.id_bodega = u.id_bodega
      WHERE b.id_empresa = $1
      GROUP BY b.id_bodega
      ORDER BY b.id_bodega ASC;
    `;
    const { rows } = await this.pool.query(query, [empresaId]);
    return rows;
  }

  async _upsertProveedorTx(client, empresaId = 9, data = {}) {
    const razonSocial = String(data.razon_social || data.razon_social_proveedor || data.proveedor_o_origen || '').trim();
    if (!razonSocial || ['PROVEEDOR GENERAL', 'INGRESO DIRECTO MAESTRO'].includes(razonSocial.toUpperCase())) {
      return null;
    }
    const rutRawInput = String(data.rut_proveedor || '').trim();
    const esPlaceholder = ['76.000.000-0', '760000000', '76.540.320-1', '765403201'].includes(rutRawInput);
    const rutLimpio = esPlaceholder ? '' : rutRawInput.replace(/[^0-9kK]/g, '').toUpperCase();

    let rutGuardar = 'SIN-RUT';
    let rutNorm = '';
    if (rutLimpio.length >= 7) {
      rutGuardar = rutRawInput;
      rutNorm = rutLimpio.slice(0, 20);
    } else {
      const slugNombre = razonSocial.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      if (slugNombre.length < 3) return null;
      rutNorm = `SR_${slugNombre}`.slice(0, 20);
    }

    const { rows } = await client.query(`
      INSERT INTO tcmp_proveedor (
        id_empresa, rut_proveedor, rut_normalizado, razon_social,
        giro, contacto_nombre, email, email_facturacion, telefono,
        direccion, comuna, ciudad,
        condicion_pago_default, ultima_compra_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
      ON CONFLICT (rut_normalizado) DO UPDATE SET
        rut_proveedor = CASE WHEN EXCLUDED.rut_proveedor <> 'SIN-RUT' THEN EXCLUDED.rut_proveedor ELSE tcmp_proveedor.rut_proveedor END,
        razon_social = EXCLUDED.razon_social,
        giro = COALESCE(NULLIF(EXCLUDED.giro, ''), tcmp_proveedor.giro),
        contacto_nombre = COALESCE(NULLIF(EXCLUDED.contacto_nombre, ''), tcmp_proveedor.contacto_nombre),
        email = COALESCE(NULLIF(EXCLUDED.email, ''), tcmp_proveedor.email),
        email_facturacion = COALESCE(NULLIF(EXCLUDED.email_facturacion, ''), EXCLUDED.email, tcmp_proveedor.email_facturacion),
        telefono = COALESCE(NULLIF(EXCLUDED.telefono, ''), tcmp_proveedor.telefono),
        direccion = COALESCE(NULLIF(EXCLUDED.direccion, ''), tcmp_proveedor.direccion),
        comuna = COALESCE(NULLIF(EXCLUDED.comuna, ''), tcmp_proveedor.comuna),
        ciudad = COALESCE(NULLIF(EXCLUDED.ciudad, ''), tcmp_proveedor.ciudad),
        ultima_compra_at = NOW(),
        updated_at = NOW()
      RETURNING id_proveedor;
    `, [
      Number(empresaId || 9),
      rutGuardar,
      rutNorm,
      razonSocial,
      data.giro || data.giro_proveedor || null,
      data.contacto_nombre || data.contacto_proveedor || null,
      data.email || data.email_proveedor || null,
      data.email_facturacion || data.email_facturacion_proveedor || data.email || data.email_proveedor || null,
      data.telefono || data.telefono_proveedor || null,
      data.direccion || data.direccion_proveedor || null,
      data.comuna || data.comuna_proveedor || null,
      data.ciudad || data.ciudad_proveedor || null,
      data.condicion_pago_default || data.condicion_pago || 'Crédito 30 días'
    ]);
    return rows[0]?.id_proveedor || null;
  }

  async getUbicaciones(idBodega = null, empresaId = 9) {
    const params = [];
    let whereSql = 'b.id_empresa = $1';
    params.push(empresaId);
    if (idBodega) {
      params.push(idBodega);
      whereSql += ` AND u.id_bodega = $${params.length}`;
    }
    const query = `
      SELECT 
        u.id_ubicacion AS id,
        u.id_ubicacion,
        u.id_bodega,
        b.nombre AS nombre_bodega,
        u.codigo,
        u.estanteria,
        u.nivel,
        u.posicion,
        u.tipo_zona,
        u.permite_mezcla_sku,
        u.estado,
        COUNT(s.id_stock)::int AS items_almacenados,
        COALESCE(SUM(s.cantidad_fisica), 0)::numeric AS total_unidades_fisicas
      FROM tinv_ubicacion u
      JOIN tinv_bodega b ON b.id_bodega = u.id_bodega
      LEFT JOIN tinv_stock s ON u.id_ubicacion = s.id_ubicacion
      WHERE ${whereSql}
      GROUP BY u.id_ubicacion, b.nombre
      ORDER BY u.id_bodega ASC, u.estanteria ASC NULLS LAST, u.nivel ASC NULLS LAST, u.posicion ASC NULLS LAST, u.codigo ASC;
    `;
    const { rows } = await this.pool.query(query, params);
    return rows;
  }

  // =========================================================================
  // 2. CATÁLOGO MAESTRO DE PRODUCTOS (SKU MUDO + CÓDIGO LEGADO)
  // =========================================================================

  async getProductos(empresaId = 9, filtros = {}) {
    let whereClauses = ['p.id_empresa = $1'];
    let params = [empresaId];
    let paramIdx = 2;

    if (filtros.search && String(filtros.search).trim()) {
      const tokens = String(filtros.search).trim().split(/\s+/).filter(Boolean);
      for (const tk of tokens) {
        whereClauses.push(`(
          p.nombre ILIKE $${paramIdx} OR 
          p.sku ILIKE $${paramIdx} OR 
          COALESCE(p.codigo_legado, '') ILIKE $${paramIdx} OR
          EXISTS (
            SELECT 1 FROM tinv_producto_referencia pr 
            WHERE pr.id_producto = p.id_producto AND pr.codigo_referencia ILIKE $${paramIdx}
          )
        )`);
        params.push(`%${tk}%`);
        paramIdx++;
      }
    }

    if (filtros.familia) {
      whereClauses.push(`p.familia = $${paramIdx}`);
      params.push(filtros.familia);
      paramIdx++;
    }

    if (filtros.impacto) {
      whereClauses.push(`p.impacto_operacional = $${paramIdx}`);
      params.push(filtros.impacto);
      paramIdx++;
    }

    if (filtros.estado) {
      whereClauses.push(`p.estado = $${paramIdx}`);
      params.push(filtros.estado);
      paramIdx++;
    } else {
      whereClauses.push(`COALESCE(p.estado, 'ACTIVO') = 'ACTIVO'`);
    }

    const query = `
      SELECT 
        p.id_producto AS id,
        p.id_empresa,
        p.sku,
        p.codigo_legado,
        p.nombre,
        p.descripcion,
        p.familia,
        p.subfamilia,
        p.unidad_medida_base AS uom,
        p.presentacion_compra,
        p.factor_conversion,
        p.tipo_control,
        p.es_rotable,
        p.impacto_operacional AS impacto,
        p.lead_time,
        p.clase_abc AS abc,
        p.stock_minimo AS min,
        p.stock_maximo AS max,
        p.punto_reorden AS rop,
        p.costo_pmp_vigente AS pmp,
        p.requiere_revalorizacion,
        p.estado,
        COALESCE(SUM(s.cantidad_fisica), 0)::numeric AS stock_fisico,
        COALESCE(SUM(s.cantidad_reservada), 0)::numeric AS stock_reservado,
        (COALESCE(SUM(s.cantidad_fisica), 0) - COALESCE(SUM(s.cantidad_reservada), 0))::numeric AS stock_disponible
      FROM tinv_producto p
      LEFT JOIN tinv_stock s ON p.id_producto = s.id_producto AND s.estado_stock = 'LIBRE'
      WHERE ${whereClauses.join(' AND ')}
      GROUP BY p.id_producto
      ORDER BY (COALESCE(SUM(s.cantidad_fisica), 0) - COALESCE(SUM(s.cantidad_reservada), 0)) DESC, p.id_producto ASC;
    `;
    const { rows } = await this.pool.query(query, params);
    return rows;
  }

  async getProductoById(idProducto, empresaId = 9) {
    const queryProd = `
      SELECT 
        p.id_producto AS id,
        p.id_empresa,
        p.sku,
        p.codigo_legado,
        p.nombre,
        p.descripcion,
        p.familia,
        p.subfamilia,
        p.unidad_medida_base AS uom,
        p.presentacion_compra,
        p.factor_conversion,
        p.tipo_control,
        p.es_rotable,
        p.impacto_operacional AS impacto,
        p.lead_time,
        p.clase_abc AS abc,
        p.stock_minimo AS min,
        p.stock_maximo AS max,
        p.punto_reorden AS rop,
        p.costo_pmp_vigente AS pmp,
        p.requiere_revalorizacion,
        p.estado,
        p.created_at
      FROM tinv_producto p
      WHERE p.id_producto = $1 AND p.id_empresa = $2;
    `;
    const { rows: prods } = await this.pool.query(queryProd, [idProducto, empresaId]);
    if (!prods.length) return null;

    const producto = prods[0];

    // Referencias OEM / Alternativas
    const { rows: refs } = await this.pool.query(`
      SELECT tipo_referencia, marca, codigo_referencia 
      FROM tinv_producto_referencia 
      WHERE id_producto = $1 ORDER BY id_referencia ASC;
    `, [idProducto]);
    producto.referencias = refs;

    // Compatibilidad de flota
    const { rows: compat } = await this.pool.query(`
      SELECT modelo_equipo, notas 
      FROM tinv_producto_compatibilidad 
      WHERE id_producto = $1 ORDER BY id_compatibilidad ASC;
    `, [idProducto]);
    producto.compatibilidad = compat;

    // Stock detallado por ubicación
    const { rows: stock } = await this.pool.query(`
      SELECT 
        s.id_stock,
        u.codigo AS ubicacion_codigo,
        u.tipo_zona,
        s.estado_stock,
        s.cantidad_fisica,
        s.cantidad_reservada,
        l.numero_lote,
        l.fecha_vencimiento,
        sr.numero_serie,
        sr.estado_rotable
      FROM tinv_stock s
      JOIN tinv_ubicacion u ON s.id_ubicacion = u.id_ubicacion
      LEFT JOIN tinv_lote l ON s.id_lote = l.id_lote
      LEFT JOIN tinv_serie sr ON s.id_serie = sr.id_serie
      WHERE s.id_producto = $1
      ORDER BY u.codigo ASC;
    `, [idProducto]);
    producto.stock_posiciones = stock;

    return producto;
  }

  async createProducto(empresaId = 9, data = {}, userId = 1) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      // 1. Obtener siguiente correlativo de SKU mnemotécnico por Familia MRO (Spec 48)
      const familia = data.familia || 'Materiales Varios';
      const FAMILIA_PREFIXES = {
        'Filtros': 'FILT',
        'Aceites y Lubricantes': 'LUBR',
        'Repuestos Taller Mecánico': 'MEC',
        'Repuestos Eléctricos': 'ELEC',
        'Material de Desgaste': 'DESG',
        'Neumaticos': 'NEUM',
        'Herramientas': 'HERR',
        'Insumos Taller de Soldadura': 'SOLD',
        'Insumos Taller de Pinturas': 'PINT',
        'EPP': 'EPP',
        'Materiales Varios': 'VARI',
        'Útiles de Oficina': 'OFIC',
        'Equipos Computacionales': 'COMP',
        'Mobiliario': 'MOBL',
        'Articulos de Aseo': 'ASEO',
        'Repuestos': 'MEC'
      };
      const prefix = FAMILIA_PREFIXES[familia] || 'VARI';
      const { rows: countRes } = await client.query(
        `SELECT COUNT(*) + 1 AS next_correlativo FROM tinv_producto WHERE sku LIKE $1;`,
        [`${prefix}-%`]
      );
      const nextNum = countRes[0].next_correlativo;
      const sku = data.sku || `${prefix}-${String(nextNum).padStart(5, '0')}`;

      // 2. Insertar producto
      const queryInsert = `
        INSERT INTO tinv_producto (
          id_empresa, sku, codigo_legado, nombre, descripcion, familia, subfamilia,
          unidad_medida_base, presentacion_compra, factor_conversion, tipo_control,
          es_rotable, impacto_operacional, lead_time, clase_abc, stock_minimo,
          stock_maximo, punto_reorden, costo_pmp_vigente, estado
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7,
          $8, $9, $10, $11,
          $12, $13, $14, $15, $16,
          $17, $18, $19, 'ACTIVO'
        ) RETURNING *;
      `;
      const values = [
        empresaId,
        sku,
        data.codigo_legado || null,
        data.nombre,
        data.descripcion || null,
        data.familia || 'Repuestos Taller Mecánico',
        data.subfamilia || null,
        data.unidad_medida_base || 'UN',
        data.presentacion_compra || null,
        Number(data.factor_conversion) || 1.0,
        data.tipo_control || 'NINGUNO',
        Boolean(data.es_rotable),
        data.impacto_operacional || 'NORMAL',
        data.lead_time || 'CORTO',
        data.clase_abc || 'C',
        Number(data.stock_minimo) || 1,
        Number(data.stock_maximo) || 5,
        Number(data.punto_reorden) || 2,
        Number(data.costo_pmp_vigente) || 0
      ];
      const { rows: prodRows } = await client.query(queryInsert, values);
      const nuevoProducto = prodRows[0];

      // 3. Insertar referencias cruzadas si vienen
      if (Array.isArray(data.referencias)) {
        for (const ref of data.referencias) {
          if (ref.codigo_referencia && ref.marca) {
            await client.query(`
              INSERT INTO tinv_producto_referencia (id_producto, tipo_referencia, marca, codigo_referencia)
              VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING;
            `, [nuevoProducto.id_producto, ref.tipo_referencia || 'OEM', ref.marca, ref.codigo_referencia]);
          }
        }
      }

      // 4. Memorizar proveedor si fue informado (incluso si stock_inicial = 0) y registrar recepción si stock_inicial > 0
      const proveedorNombreRaw = (data.proveedor_o_origen || '').trim();
      const idProveedorMemorizado = proveedorNombreRaw
        ? await this._upsertProveedorTx(client, empresaId, { ...data, razon_social: proveedorNombreRaw })
        : null;

      const stockInicial = Number(data.stock_inicial || 0);
      if (stockInicial > 0) {
        const idUbicacion = Number(data.id_ubicacion) || 1;
        const costoCompra = Number(data.costo_unitario_compra || data.costo_pmp_vigente || 0);
        const proveedorNombre = proveedorNombreRaw || 'Ingreso Directo Maestro';
        const rutProv = data.rut_proveedor ? String(data.rut_proveedor).trim() : null;
        const numFactura = data.numero_factura ? String(data.numero_factura).trim() : null;
        const fechaDoc = data.fecha_documento || null;
        const idProveedor = idProveedorMemorizado;

        const { rows: seqRes } = await client.query(`SELECT nextval('seq_tinv_recepcion_folio') AS next_val;`);
        const folio = `REC-2610-${String(seqRes[0].next_val).padStart(4, '0')}`;

        const { rows: recRows } = await client.query(`
          INSERT INTO tinv_recepcion (
            id_empresa, numero_folio, tipo_ingreso, proveedor_o_origen,
            documento_referencia, estado, id_usuario_recepcion,
            id_proveedor, rut_proveedor, numero_factura, fecha_documento, observaciones
          ) VALUES ($1, $2, $3, $4, $5, 'CONFIRMADA', $6, $7, $8, $9, COALESCE($10::date, CURRENT_DATE), $11)
          RETURNING id_recepcion;
        `, [
          empresaId, folio, data.tipo_ingreso || 'COMPRA', proveedorNombre,
          numFactura || data.documento_referencia || folio, userId,
          idProveedor, rutProv, numFactura, fechaDoc,
          data.observaciones_ingreso || 'Ingreso inicial desde Maestro de Existencias'
        ]);
        const idRecepcion = recRows[0].id_recepcion;

        await client.query(`
          INSERT INTO tinv_recepcion_linea (
            id_recepcion, id_producto, cantidad_recibida, unidad_presentacion,
            factor_conversion, costo_unitario_moneda, id_ubicacion_destino
          ) VALUES ($1, $2, $3, $4, 1, $5, $6);
        `, [idRecepcion, nuevoProducto.id_producto, stockInicial, data.unidad_medida_base || 'UN', costoCompra, idUbicacion]);

        await client.query(`
          INSERT INTO tinv_stock (id_empresa, id_producto, id_ubicacion, estado_stock, cantidad_fisica, cantidad_reservada)
          VALUES ($1, $2, $3, 'LIBRE', $4, 0)
          ON CONFLICT (id_empresa, id_producto, id_ubicacion, COALESCE(id_lote, 0), COALESCE(id_serie, 0), estado_stock)
          DO UPDATE SET cantidad_fisica = tinv_stock.cantidad_fisica + EXCLUDED.cantidad_fisica, updated_at = NOW();
        `, [empresaId, nuevoProducto.id_producto, idUbicacion, stockInicial]);

        await client.query(`
          INSERT INTO tinv_movimiento (
            id_empresa, tipo_movimiento, documento_tipo, documento_folio,
            id_producto, id_ubicacion, cantidad, costo_unitario_pmp,
            stock_anterior, stock_posterior, id_usuario, observaciones,
            id_recepcion, id_proveedor, rut_proveedor, proveedor_nombre,
            numero_factura, costo_unitario_compra
          ) VALUES (
            $1, 'RECEPCION_COMPRA', 'REC', $2,
            $3, $4, $5, $6,
            0, $5, $7, $8,
            $9, $10, $11, $12,
            $13, $14
          );
        `, [
          empresaId, numFactura ? `FACT-${numFactura}` : folio,
          nuevoProducto.id_producto, idUbicacion, stockInicial, costoCompra,
          userId, data.observaciones_ingreso || `Alta Maestro con proveedor: ${proveedorNombre}`,
          idRecepcion, idProveedor, rutProv, proveedorNombre,
          numFactura, costoCompra
        ]);
      }

      await client.query('COMMIT');
      return nuevoProducto;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // =========================================================================
  // 3. EXISTENCIAS (QUANTS) & ALERTAS DE REPOSICIÓN
  // =========================================================================

  async getExistencias(empresaId = 9, filtros = {}) {
    let whereClauses = ['s.id_empresa = $1'];
    let params = [empresaId];
    let paramIdx = 2;

    if (filtros.estado_stock && filtros.estado_stock !== 'TODOS') {
      whereClauses.push(`s.estado_stock = $${paramIdx}`);
      params.push(filtros.estado_stock);
      paramIdx++;
    }

    if (filtros.id_bodega) {
      whereClauses.push(`u.id_bodega = $${paramIdx}`);
      params.push(Number(filtros.id_bodega));
      paramIdx++;
    }

    if (filtros.id_producto) {
      whereClauses.push(`s.id_producto = $${paramIdx}`);
      params.push(Number(filtros.id_producto));
      paramIdx++;
    }

    if (filtros.solo_con_stock === 'true' || filtros.solo_con_stock === true) {
      whereClauses.push(`s.cantidad_fisica > 0`);
    }

    const query = `
      SELECT 
        s.id_stock AS id,
        s.id_producto,
        p.sku,
        p.codigo_legado,
        p.nombre AS producto_nombre,
        p.unidad_medida_base AS uom,
        p.costo_pmp_vigente AS pmp,
        u.id_ubicacion,
        u.codigo AS ubicacion_codigo,
        u.id_bodega,
        u.tipo_zona,
        s.estado_stock,
        s.cantidad_fisica,
        s.cantidad_reservada,
        (s.cantidad_fisica - s.cantidad_reservada)::numeric AS cantidad_disponible,
        l.numero_lote,
        l.fecha_vencimiento,
        sr.numero_serie,
        sr.estado_rotable,
        ROUND(s.cantidad_fisica * p.costo_pmp_vigente, 2) AS valorizacion_total
      FROM tinv_stock s
      JOIN tinv_producto p ON s.id_producto = p.id_producto
      JOIN tinv_ubicacion u ON s.id_ubicacion = u.id_ubicacion
      LEFT JOIN tinv_lote l ON s.id_lote = l.id_lote
      LEFT JOIN tinv_serie sr ON s.id_serie = sr.id_serie
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY p.nombre ASC, u.codigo ASC;
    `;
    const { rows } = await this.pool.query(query, params);
    return rows;
  }

  async getAlertasReposicion(empresaId = 9) {
    const query = `
      SELECT 
        p.id_producto AS id,
        p.sku,
        p.codigo_legado,
        p.nombre,
        p.familia,
        p.unidad_medida_base AS uom,
        p.presentacion_compra,
        p.factor_conversion,
        p.impacto_operacional AS impacto,
        p.lead_time,
        p.stock_minimo AS min,
        p.stock_maximo AS max,
        p.punto_reorden AS rop,
        p.costo_pmp_vigente AS pmp,
        COALESCE(SUM(s.cantidad_fisica), 0)::numeric AS stock_fisico,
        COALESCE(SUM(s.cantidad_reservada), 0)::numeric AS stock_reservado,
        (COALESCE(SUM(s.cantidad_fisica), 0) - COALESCE(SUM(s.cantidad_reservada), 0))::numeric AS stock_neto,
        GREATEST(0, (p.stock_maximo - (COALESCE(SUM(s.cantidad_fisica), 0) - COALESCE(SUM(s.cantidad_reservada), 0))))::numeric AS sugerido_compra
      FROM tinv_producto p
      LEFT JOIN tinv_stock s ON p.id_producto = s.id_producto AND s.estado_stock = 'LIBRE'
      WHERE p.id_empresa = $1 AND p.estado = 'ACTIVO'
      GROUP BY p.id_producto
      HAVING (COALESCE(SUM(s.cantidad_fisica), 0) - COALESCE(SUM(s.cantidad_reservada), 0)) <= p.punto_reorden
      ORDER BY 
        CASE p.impacto_operacional 
          WHEN 'CRITICO' THEN 1 
          WHEN 'IMPORTANTE' THEN 2 
          ELSE 3 
        END ASC,
        (COALESCE(SUM(s.cantidad_fisica), 0) - COALESCE(SUM(s.cantidad_reservada), 0)) ASC;
    `;
    const { rows } = await this.pool.query(query, [empresaId]);
    return rows;
  }

  // =========================================================================
  // 4. RECEPCIÓN DE MATERIALES (CABECERA + LÍNEAS DOCUMENTALES)
  // =========================================================================

  async crearRecepcion(empresaId = 9, userId = 1, data = {}) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: seqRes } = await client.query(`SELECT nextval('seq_tinv_recepcion_folio') AS next_val;`);
      const folio = `REC-2610-${String(seqRes[0].next_val).padStart(4, '0')}`;

      const proveedorNombre = (data.proveedor_o_origen || 'Proveedor General').trim();
      const rutProveedor = data.rut_proveedor ? String(data.rut_proveedor).trim() : null;
      const numFactura = data.numero_factura ? String(data.numero_factura).trim() : null;
      const numGuia = data.numero_guia ? String(data.numero_guia).trim() : null;
      const fechaDocumento = data.fecha_documento || null;

      let idProveedor = data.id_proveedor ? Number(data.id_proveedor) : null;
      if (!idProveedor && proveedorNombre && proveedorNombre !== 'Proveedor General') {
        idProveedor = await this._upsertProveedorTx(client, empresaId, { ...data, razon_social: proveedorNombre });
      }

      const queryRec = `
        INSERT INTO tinv_recepcion (
          id_empresa, numero_folio, tipo_ingreso, proveedor_o_origen,
          documento_referencia, estado, id_usuario_recepcion,
          id_oc, id_proveedor, rut_proveedor, numero_factura, numero_guia, fecha_documento, observaciones
        ) VALUES ($1, $2, $3, $4, $5, 'CONFIRMADA', $6, $7, $8, $9, $10, $11, COALESCE($12::date, CURRENT_DATE), $13)
        RETURNING *;
      `;
      const { rows: recRows } = await client.query(queryRec, [
        empresaId,
        folio,
        data.tipo_ingreso || 'COMPRA',
        proveedorNombre,
        data.documento_referencia || (numFactura ? `FACT-${numFactura}` : 'Guía / OC'),
        userId,
        data.id_oc ? Number(data.id_oc) : null,
        idProveedor,
        rutProveedor,
        numFactura,
        numGuia,
        fechaDocumento,
        data.observaciones || null
      ]);
      const recepcion = recRows[0];

      // Procesar líneas
      if (Array.isArray(data.lineas)) {
        for (const lin of data.lineas) {
          const idUbicDestino = Number(lin.id_ubicacion_destino || lin.id_ubicacion) || 1;
          const cantidadRecibida = Number(lin.cantidad_recibida) || 1;
          const factorConv = Number(lin.factor_conversion) || 1.0;
          const cantidadBase = cantidadRecibida * factorConv;
          const costoMoneda = Number(lin.costo_unitario_moneda) || 0;
          const costoBase = Math.round(costoMoneda / factorConv);

          // 1. Insertar línea de recepción
          await client.query(`
            INSERT INTO tinv_recepcion_linea (
              id_recepcion, id_producto, cantidad_recibida, unidad_presentacion,
              factor_conversion, costo_unitario_moneda, id_ubicacion_destino, lote_texto, serie_texto
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9);
          `, [
            recepcion.id_recepcion, lin.id_producto, cantidadRecibida,
            lin.unidad_presentacion || 'UN', factorConv, costoMoneda,
            idUbicDestino, lin.lote_texto || null, lin.serie_texto || null
          ]);

          // 2. Obtener saldo actual del producto para recálculo PMP
          const { rows: pRows } = await client.query(`
            SELECT costo_pmp_vigente, 
              (SELECT COALESCE(SUM(cantidad_fisica), 0) FROM tinv_stock WHERE id_producto = $1) AS stock_total
            FROM tinv_producto WHERE id_producto = $1 FOR UPDATE;
          `, [lin.id_producto]);

          const pmpActual = Number(pRows[0]?.costo_pmp_vigente) || 0;
          const stockActual = Number(pRows[0]?.stock_total) || 0;

          // Cálculo PMP: ((Stock * PMP) + (CantBase * CostoBase)) / (Stock + CantBase)
          let nuevoPmp = costoBase;
          if (stockActual + cantidadBase > 0 && costoBase > 0) {
            nuevoPmp = Math.round(((stockActual * pmpActual) + (cantidadBase * costoBase)) / (stockActual + cantidadBase));
          }

          // Actualizar PMP en producto
          await client.query(`
            UPDATE tinv_producto 
            SET costo_pmp_vigente = $1, estado = 'ACTIVO' 
            WHERE id_producto = $2;
          `, [nuevoPmp, lin.id_producto]);

          // 3. Upsert en tinv_stock (Quant)
          const { rows: stRows } = await client.query(`
            SELECT id_stock, cantidad_fisica FROM tinv_stock
            WHERE id_empresa = $1 AND id_producto = $2 AND id_ubicacion = $3 AND estado_stock = 'LIBRE';
          `, [empresaId, lin.id_producto, idUbicDestino]);

          let stockAnt = 0;
          let stockPost = cantidadBase;

          if (stRows.length) {
            stockAnt = Number(stRows[0].cantidad_fisica);
            stockPost = stockAnt + cantidadBase;
            await client.query(`
              UPDATE tinv_stock 
              SET cantidad_fisica = cantidad_fisica + $1, updated_at = NOW()
              WHERE id_stock = $2;
            `, [cantidadBase, stRows[0].id_stock]);
          } else {
            await client.query(`
              INSERT INTO tinv_stock (id_empresa, id_producto, id_ubicacion, estado_stock, cantidad_fisica, cantidad_reservada)
              VALUES ($1, $2, $3, 'LIBRE', $4, 0);
            `, [empresaId, lin.id_producto, idUbicDestino, cantidadBase]);
          }

          // 4. Asiento en Kardex Inmutable (tinv_movimiento)
          const docFolioMov = numFactura ? `FACT-${numFactura}` : (data.documento_referencia || folio);
          await client.query(`
            INSERT INTO tinv_movimiento (
              id_empresa, tipo_movimiento, documento_tipo, documento_folio,
              id_producto, id_ubicacion, cantidad, costo_unitario_pmp,
              stock_anterior, stock_posterior, id_usuario, observaciones,
              id_recepcion, id_proveedor, rut_proveedor, proveedor_nombre,
              numero_factura, numero_guia, costo_unitario_compra
            ) VALUES (
              $1, 'RECEPCION_COMPRA', $2, $3,
              $4, $5, $6, $7,
              $8, $9, $10, $11,
              $12, $13, $14, $15,
              $16, $17, $18
            );
          `, [
            empresaId,
            numFactura ? 'FACTURA' : 'REC',
            docFolioMov,
            lin.id_producto,
            idUbicDestino,
            cantidadBase,
            nuevoPmp,
            stockAnt,
            stockPost,
            userId,
            data.observaciones || `Recepción ${data.tipo_ingreso || 'COMPRA'} (${proveedorNombre}): ${data.documento_referencia || folio}`,
            recepcion.id_recepcion,
            idProveedor,
            rutProveedor,
            proveedorNombre,
            numFactura,
            numGuia,
            costoBase
          ]);
        }
      }

      await client.query('COMMIT');
      return recepcion;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // =========================================================================
  // 5. DESPACHO A OT Y DEVOLUCIONES (PWA TALLER)
  // =========================================================================

  async despacharOt(empresaId = 9, userId = 1, data = {}) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const { id_ot, id_producto, id_ubicacion, cantidad } = data;
      const cantSalida = Number(cantidad) || 1;

      // 1. Verificar stock disponible en la posición
      const { rows: stRows } = await client.query(`
        SELECT id_stock, cantidad_fisica, cantidad_reservada 
        FROM tinv_stock 
        WHERE id_empresa = $1 AND id_producto = $2 AND id_ubicacion = $3 AND estado_stock = 'LIBRE'
        FOR UPDATE;
      `, [empresaId, id_producto, id_ubicacion]);

      if (!stRows.length || Number(stRows[0].cantidad_fisica) < cantSalida) {
        throw new Error('STOCK_INSUFICIENTE: La ubicación seleccionada no cuenta con stock físico suficiente.');
      }

      const stockAnt = Number(stRows[0].cantidad_fisica);
      const stockPost = stockAnt - cantSalida;

      // 2. Rebajar stock
      await client.query(`
        UPDATE tinv_stock 
        SET cantidad_fisica = cantidad_fisica - $1,
            cantidad_reservada = GREATEST(0, cantidad_reservada - $1),
            updated_at = NOW()
        WHERE id_stock = $2;
      `, [cantSalida, stRows[0].id_stock]);

      // 3. Obtener PMP vigente del producto
      const { rows: prodRows } = await client.query(`
        SELECT p.nombre, p.unidad_medida_base, p.costo_pmp_vigente, ot.numero_ot 
        FROM tinv_producto p
        CROSS JOIN tmnt_ot ot
        WHERE p.id_producto = $1 AND ot.id_ot = $2;
      `, [id_producto, id_ot]);

      const prodInfo = prodRows[0];
      const pmpCosto = Number(prodInfo?.costo_pmp_vigente) || 0;
      const folioOt = prodInfo?.numero_ot || `OT-${id_ot}`;

      // 4. Asiento en Kardex Inmutable
      const { rows: movRows } = await client.query(`
        INSERT INTO tinv_movimiento (
          id_empresa, tipo_movimiento, documento_tipo, documento_folio,
          id_producto, id_ubicacion, cantidad, costo_unitario_pmp,
          stock_anterior, stock_posterior, id_usuario, observaciones
        ) VALUES (
          $1, 'SALIDA_OT', 'OT_MNT', $2,
          $3, $4, -$5, $6,
          $7, $8, $9, $10
        ) RETURNING id_movimiento;
      `, [
        empresaId, folioOt, id_producto, id_ubicacion, cantSalida, pmpCosto,
        stockAnt, stockPost, userId, `Despacho PWA taller a ${folioOt}`
      ]);

      const idMov = movRows[0].id_movimiento;

      // 5. Imputar repuesto a la OT de mantenimiento
      await client.query(`
        INSERT INTO tmnt_ot_repuesto (
          id_empresa, id_ot, id_producto, id_ubicacion, id_movimiento_kardex,
          origen_insumo, estado, descripcion_material,
          cantidad, cantidad_solicitada, cantidad_entregada,
          unidad_medida, costo_unitario, costo_total,
          fecha_solicitud, fecha_primera_entrega, fecha_entrega, id_user_entrega
        ) VALUES (
          $1, $2, $3, $4, $5,
          'BODEGA_WMS', 'ENTREGADO', $6,
          $7, $7, $7,
          $8, $9, $10,
          NOW(), NOW(), NOW(), $11
        );
      `, [
        empresaId, id_ot, id_producto, id_ubicacion, idMov,
        prodInfo.nombre, cantSalida, prodInfo.unidad_medida_base || 'UN',
        pmpCosto, cantSalida * pmpCosto, userId
      ]);

      await client.query('COMMIT');
      return { success: true, id_movimiento: idMov, folio_ot: folioOt, costo_imputado: cantSalida * pmpCosto };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // 5.1 Despacho de Línea Solicitada por Taller (SPEC-095 v1.2: Soporte parcial e hitos horarios)
  async despacharLineaOt(empresaId = 9, userId = 1, data = {}) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const { id_ot_repuesto, id_ubicacion, cantidad_despachar, cerrar_saldo_pendiente = false } = data;
      if (!id_ot_repuesto) throw new Error('ID_OT_REPUESTO_REQUERIDO');
      if (!id_ubicacion) throw new Error('ID_UBICACION_REQUERIDO');

      // 1. Obtener la fila de repuesto solicitada con lock exclusivo en tmnt_ot_repuesto
      const { rows: repRows } = await client.query(`
        SELECT r.*, ot.numero_ot, ot.id_ot
        FROM tmnt_ot_repuesto r
        JOIN tmnt_ot ot ON r.id_ot = ot.id_ot
        WHERE r.id_ot_repuesto = $1
        FOR UPDATE OF r;
      `, [id_ot_repuesto]);

      if (!repRows.length) throw new Error('REPUESTO_NO_ENCONTRADO');
      const rep = repRows[0];

      if (rep.origen_insumo !== 'BODEGA_WMS' || !rep.id_producto) {
        throw new Error('ORIGEN_NO_DESPACHABLE: Solo se pueden despachar desde pañol repuestos con origen BODEGA_WMS y producto catalogado.');
      }

      const estadoActual = String(rep.estado || 'SOLICITADO').toUpperCase();
      if (estadoActual === 'ENTREGADO') {
        throw new Error('LINEA_YA_DESPACHADA: Este requerimiento de taller ya fue despachado en su totalidad.');
      }
      if (['DEVUELTO', 'CANCELADO'].includes(estadoActual)) {
        throw new Error(`LINEA_NO_DESPACHABLE: No se puede despachar una línea en estado ${estadoActual}.`);
      }

      const cantSolicitada = parseFloat(rep.cantidad_solicitada || rep.cantidad || 1);
      const entregadoPrevio = parseFloat(rep.cantidad_entregada || 0);
      const saldoPendiente = Math.max(0, cantSolicitada - entregadoPrevio);
      const cantADespachar = parseFloat(cantidad_despachar || saldoPendiente || 1);
      if (cantADespachar <= 0) throw new Error('CANTIDAD_INVALIDA');

      // 2. Obtener datos del producto y usuario
      const { rows: prodRows } = await client.query(`
        SELECT id_producto, sku, nombre, costo_pmp_vigente, unidad_medida_base
        FROM tinv_producto
        WHERE id_producto = $1;
      `, [rep.id_producto]);

      if (!prodRows.length) throw new Error('PRODUCTO_NO_ENCONTRADO');
      const prod = prodRows[0];
      const pmpCosto = parseFloat(prod.costo_pmp_vigente) || 0;

      const { rows: usrRows } = await client.query(`
        SELECT TRIM(CONCAT(name_frst, ' ', COALESCE(apellido_pat, ''))) AS nombre_completo, email
        FROM tsec_users WHERE id_user = $1 LIMIT 1;
      `, [userId]);
      const nombreBodeguero = (usrRows[0]?.nombre_completo || usrRows[0]?.email || 'Bodega Central').trim();

      // 3. Validar stock en la ubicación de pañol
      const { rows: stRows } = await client.query(`
        SELECT s.id_stock, s.cantidad_fisica, u.id_bodega, u.codigo AS codigo_ubicacion
        FROM tinv_stock s
        JOIN tinv_ubicacion u ON u.id_ubicacion = s.id_ubicacion
        WHERE s.id_empresa = $1 AND s.id_producto = $2 AND s.id_ubicacion = $3 AND s.estado_stock = 'LIBRE'
        FOR UPDATE OF s;
      `, [empresaId, rep.id_producto, id_ubicacion]);

      if (!stRows.length || parseFloat(stRows[0].cantidad_fisica) < cantADespachar) {
        const disponible = stRows.length ? parseFloat(stRows[0].cantidad_fisica) : 0;
        throw new Error(`STOCK_INSUFICIENTE: Stock físico en casillero (${disponible}) es menor que la cantidad a despachar (${cantADespachar})`);
      }

      const st = stRows[0];
      const stockAnt = parseFloat(st.cantidad_fisica);
      const stockPost = stockAnt - cantADespachar;

      // 4. Decrementar stock
      await client.query(`
        UPDATE tinv_stock
        SET cantidad_fisica = $1, updated_at = NOW()
        WHERE id_stock = $2;
      `, [stockPost, st.id_stock]);

      // 5. Asiento inmutable en Kardex (cantidad negativa para salida)
      const folioOtReal = rep.numero_ot || `OT-${rep.id_ot}`;
      const { rows: movRows } = await client.query(`
        INSERT INTO tinv_movimiento (
          id_empresa, id_bodega, id_producto, tipo_movimiento,
          cantidad, referencia, observaciones, stock_anterior, stock_nuevo,
          documento_tipo, documento_folio, id_ubicacion,
          costo_unitario_pmp, stock_posterior, id_usuario, usuario_registro
        ) VALUES (
          $1, $2, $3, 'SALIDA_OT',
          $4, $5, $6, $7, $8,
          'OT_MNT', $9, $10,
          $11, $12, $13, $14
        ) RETURNING id_movimiento;
      `, [
        empresaId, st.id_bodega, rep.id_producto,
        -cantADespachar, folioOtReal, `Despacho de picking pañol a ${folioOtReal}`,
        stockAnt, stockPost, folioOtReal, id_ubicacion,
        pmpCosto, stockPost, userId, nombreBodeguero
      ]);

      const idMov = movRows[0].id_movimiento;
      const nuevoEntregado = entregadoPrevio + cantADespachar;
      const nuevoEstado = (nuevoEntregado >= cantSolicitada || Boolean(cerrar_saldo_pendiente)) ? 'ENTREGADO' : 'PARCIAL';
      const costoTotalDevengado = nuevoEntregado * pmpCosto;

      const hitoEntrega = [{
        fecha: new Date().toISOString(),
        cantidad: cantADespachar,
        id_ubicacion: Number(id_ubicacion),
        codigo_ubicacion: st.codigo_ubicacion,
        id_usuario: userId,
        nombre_usuario: nombreBodeguero,
        id_movimiento_kardex: idMov
      }];

      // 6. Actualizar tmnt_ot_repuesto preservando cantidad_solicitada intacta
      const { rows: updatedRep } = await client.query(`
        UPDATE tmnt_ot_repuesto
        SET estado = $1,
            cantidad = $2,
            cantidad_entregada = $2,
            costo_unitario = $3,
            costo_total = $4,
            id_ubicacion = $5,
            id_movimiento_kardex = $6,
            proveedor_o_documento = 'Bodega Central WMS',
            fecha_primera_entrega = COALESCE(fecha_primera_entrega, NOW()),
            fecha_entrega = NOW(),
            id_user_entrega = $7,
            historial_entregas = COALESCE(historial_entregas, '[]'::jsonb) || $8::jsonb
        WHERE id_ot_repuesto = $9
        RETURNING *;
      `, [
        nuevoEstado,
        nuevoEntregado,
        pmpCosto,
        costoTotalDevengado,
        id_ubicacion,
        idMov,
        userId,
        JSON.stringify(hitoEntrega),
        id_ot_repuesto
      ]);

      await client.query('COMMIT');
      return {
        ...updatedRep[0],
        sku: prod.sku,
        codigo_ubicacion: st.codigo_ubicacion
      };
    } catch (err) {
      await client.query('ROLLBACK');
      console.error('Error en despacharLineaOt:', err);
      throw err;
    } finally {
      client.release();
    }
  }

  async devolverOt(empresaId = 9, userId = 1, data = {}) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const { id_ot_repuesto, id_ubicacion_destino, cantidad_devolver } = data;
      const cantDev = Number(cantidad_devolver) || 1;

      // 1. Obtener datos del repuesto original
      const { rows: repRows } = await client.query(`
        SELECT r.*, ot.numero_ot 
        FROM tmnt_ot_repuesto r
        JOIN tmnt_ot ot ON r.id_ot = ot.id_ot
        WHERE r.id_ot_repuesto = $1 FOR UPDATE;
      `, [id_ot_repuesto]);

      if (!repRows.length) throw new Error('REPUESTO_NO_ENCONTRADO');
      const rep = repRows[0];

      const cantEntregadaActual = Number(rep.cantidad_entregada ?? rep.cantidad ?? 0);
      if (rep.origen_insumo !== 'BODEGA_WMS' || rep.estado === 'SOLICITADO' || cantEntregadaActual <= 0) {
        throw new Error('DEVOLUCION_INVALIDA: Solo se pueden devolver a bodega repuestos WMS efectivamente entregados.');
      }
      if (cantDev > cantEntregadaActual) {
        throw new Error(`CANTIDAD_EXCEDE_ENTREGADO: No puede devolver ${cantDev}; entregado vigente: ${cantEntregadaActual}.`);
      }

      // 2. Incrementar stock en ubicación destino
      const { rows: stRows } = await client.query(`
        SELECT id_stock, cantidad_fisica FROM tinv_stock
        WHERE id_empresa = $1 AND id_producto = $2 AND id_ubicacion = $3 AND estado_stock = 'LIBRE';
      `, [empresaId, rep.id_producto, id_ubicacion_destino]);

      let stockAnt = 0;
      let stockPost = cantDev;

      if (stRows.length) {
        stockAnt = Number(stRows[0].cantidad_fisica);
        stockPost = stockAnt + cantDev;
        await client.query(`
          UPDATE tinv_stock SET cantidad_fisica = cantidad_fisica + $1, updated_at = NOW()
          WHERE id_stock = $2;
        `, [cantDev, stRows[0].id_stock]);
      } else {
        await client.query(`
          INSERT INTO tinv_stock (id_empresa, id_producto, id_ubicacion, estado_stock, cantidad_fisica, cantidad_reservada)
          VALUES ($1, $2, $3, 'LIBRE', $4, 0);
        `, [empresaId, rep.id_producto, id_ubicacion_destino, cantDev]);
      }

      // 3. Registrar movimiento DEVOLUCION_OT al costo original de salida
      await client.query(`
        INSERT INTO tinv_movimiento (
          id_empresa, tipo_movimiento, documento_tipo, documento_folio,
          id_producto, id_ubicacion, cantidad, costo_unitario_pmp,
          stock_anterior, stock_posterior, id_usuario, observaciones
        ) VALUES (
          $1, 'DEVOLUCION_OT', 'OT_MNT', $2,
          $3, $4, $5, $6,
          $7, $8, $9, $10
        );
      `, [
        empresaId, rep.numero_ot, rep.id_producto, id_ubicacion_destino,
        cantDev, rep.costo_unitario, stockAnt, stockPost, userId,
        `Devolución de material sobrante desde ${rep.numero_ot}`
      ]);

      // 4. Rebajar cantidad y cantidad_entregada en tmnt_ot_repuesto
      if (cantEntregadaActual <= cantDev) {
        await client.query(`
          UPDATE tmnt_ot_repuesto
          SET estado = 'DEVUELTO', cantidad = 0, cantidad_entregada = 0, costo_total = 0
          WHERE id_ot_repuesto = $1;
        `, [id_ot_repuesto]);
      } else {
        const restante = cantEntregadaActual - cantDev;
        await client.query(`
          UPDATE tmnt_ot_repuesto
          SET cantidad = $1, cantidad_entregada = $1, costo_total = $1 * COALESCE(costo_unitario, 0)
          WHERE id_ot_repuesto = $2;
        `, [restante, id_ot_repuesto]);
      }

      await client.query('COMMIT');
      return { success: true, cantidad_devuelta: cantDev, costo_rebajado: cantDev * Number(rep.costo_unitario) };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getConsumosOt(empresaId = 9) {
    const query = `
      SELECT 
        r.id_ot_repuesto,
        r.id_ot,
        ot.numero_ot,
        ot.estado AS ot_estado,
        eq.marca AS equipo_marca,
        COALESCE(eq.json_data->>'tipo_planilla', eq.modelo, eq.patente) AS equipo_nombre,
        eq.patente,
        r.id_producto,
        p.sku,
        COALESCE(r.descripcion_material, p.nombre) AS descripcion_material,
        COALESCE(r.unidad_medida, p.unidad_medida_base, 'UN') AS unidad_medida,
        r.cantidad,
        r.cantidad_solicitada,
        COALESCE(r.cantidad_entregada, r.cantidad) AS cantidad_entregada,
        r.costo_unitario,
        r.costo_total,
        r.origen_insumo,
        r.id_ubicacion,
        u.codigo AS codigo_ubicacion,
        r.estado,
        r.fecha_solicitud,
        r.fecha_primera_entrega,
        r.fecha_entrega,
        TRIM(CONCAT(ue.name_frst, ' ', COALESCE(ue.apellido_pat, ''))) AS usuario_entrega_nombre,
        ot.fecha_creacion
      FROM tmnt_ot_repuesto r
      JOIN tmnt_ot ot ON ot.id_ot = r.id_ot
      LEFT JOIN tequ_equipo eq ON eq.id_equipo = ot.id_equipo
      LEFT JOIN tinv_producto p ON p.id_producto = r.id_producto
      LEFT JOIN tinv_ubicacion u ON u.id_ubicacion = r.id_ubicacion
      LEFT JOIN tsec_users ue ON ue.id_user = r.id_user_entrega
      WHERE r.id_empresa = $1
        AND r.origen_insumo = 'BODEGA_WMS'
        AND COALESCE(r.estado, 'ENTREGADO') IN ('ENTREGADO', 'PARCIAL', 'DEVUELTO')
        AND (COALESCE(r.cantidad_entregada, r.cantidad, 0) > 0 OR r.estado = 'DEVUELTO')
      ORDER BY COALESCE(r.fecha_entrega, ot.fecha_creacion) DESC, r.id_ot_repuesto DESC;
    `;
    const { rows } = await this.pool.query(query, [empresaId]);
    return rows;
  }

  // =========================================================================
  // 6. KARDEX INMUTABLE Y AUDITORÍA
  // =========================================================================

  async getKardexMovimientos(empresaId = 9, filtros = {}) {
    let whereClauses = ['m.id_empresa = $1'];
    let params = [empresaId];
    let paramIdx = 2;

    if (filtros.id_producto) {
      whereClauses.push(`m.id_producto = $${paramIdx}`);
      params.push(Number(filtros.id_producto));
      paramIdx++;
    }

    if (filtros.tipo_movimiento) {
      whereClauses.push(`m.tipo_movimiento = $${paramIdx}`);
      params.push(filtros.tipo_movimiento);
      paramIdx++;
    }

    if (filtros.flujo === 'INGRESOS') {
      whereClauses.push(`m.cantidad > 0`);
    } else if (filtros.flujo === 'SALIDAS') {
      whereClauses.push(`m.cantidad < 0`);
    }

    if (filtros.fecha_desde) {
      whereClauses.push(`m.fecha_movimiento >= $${paramIdx}::date`);
      params.push(filtros.fecha_desde);
      paramIdx++;
    }

    if (filtros.fecha_hasta) {
      whereClauses.push(`m.fecha_movimiento < ($${paramIdx}::date + INTERVAL '1 day')`);
      params.push(filtros.fecha_hasta);
      paramIdx++;
    }

    if (filtros.q && String(filtros.q).trim()) {
      whereClauses.push(`(
        COALESCE(m.documento_folio, '') ILIKE $${paramIdx}
        OR COALESCE(m.proveedor_nombre, '') ILIKE $${paramIdx}
        OR COALESCE(r.proveedor_o_origen, '') ILIKE $${paramIdx}
        OR COALESCE(m.numero_factura, '') ILIKE $${paramIdx}
        OR COALESCE(r.numero_factura, '') ILIKE $${paramIdx}
        OR COALESCE(m.receptor_area_persona, '') ILIKE $${paramIdx}
        OR COALESCE(m.autorizado_por_nombre, '') ILIKE $${paramIdx}
        OR COALESCE(m.categoria_consumo, '') ILIKE $${paramIdx}
        OR COALESCE(m.observaciones, '') ILIKE $${paramIdx}
        OR p.sku ILIKE $${paramIdx}
        OR p.nombre ILIKE $${paramIdx}
      )`);
      params.push(`%${String(filtros.q).trim()}%`);
      paramIdx++;
    }

    const limitVal = filtros.limit
      ? Math.min(5000, Math.max(1, Number(filtros.limit)))
      : (filtros.id_producto ? 2000 : 300);

    const query = `
      SELECT 
        m.id_movimiento AS id,
        m.fecha_movimiento,
        m.tipo_movimiento,
        CASE WHEN m.cantidad >= 0 THEN 'INGRESO' ELSE 'SALIDA' END AS flujo,
        m.documento_tipo,
        m.documento_folio,
        m.documento_folio AS documento_referencia,
        p.id_producto,
        p.sku,
        p.codigo_legado,
        p.nombre AS producto_nombre,
        p.unidad_medida_base AS uom,
        u.codigo AS ubicacion_codigo,
        m.cantidad,
        m.costo_unitario_pmp,
        m.costo_unitario_pmp AS costo_unitario,
        COALESCE(m.costo_unitario_compra, rl.costo_unitario_base, rl.costo_unitario_moneda) AS costo_unitario_compra,
        (ABS(m.cantidad) * COALESCE(m.costo_unitario_compra, m.costo_unitario_pmp)) AS costo_total,
        m.stock_anterior,
        m.stock_posterior,
        m.id_usuario,
        COALESCE(NULLIF(m.usuario_registro, ''), TRIM(CONCAT(u_reg.name_frst, ' ', COALESCE(u_reg.apellido_pat, ''))), u_reg.email, 'Sistema WMS') AS usuario_registro,
        COALESCE(NULLIF(m.proveedor_nombre, ''), NULLIF(r.proveedor_o_origen, '')) AS proveedor_nombre,
        COALESCE(NULLIF(m.rut_proveedor, ''), NULLIF(r.rut_proveedor, '')) AS rut_proveedor,
        COALESCE(NULLIF(m.numero_factura, ''), NULLIF(r.numero_factura, ''), CASE WHEN r.documento_referencia ILIKE 'FACT%' THEN r.documento_referencia ELSE NULL END) AS numero_factura,
        COALESCE(NULLIF(m.numero_guia, ''), NULLIF(r.numero_guia, '')) AS numero_guia,
        COALESCE(r.fecha_documento, m.fecha_movimiento::date) AS fecha_documento,
        m.motivo_baja,
        m.id_movimiento_reversado,
        m.categoria_consumo,
        m.receptor_area_persona,
        m.autorizado_por_nombre,
        m.autorizado_por_correo,
        m.fecha_autorizacion,
        m.id_doc_autorizacion,
        CASE WHEN m.id_doc_autorizacion IS NOT NULL THEN '/api/archivo/ver/' || m.id_doc_autorizacion::text ELSE NULL END AS url_respaldo,
        m.observaciones
      FROM tinv_movimiento m
      JOIN tinv_producto p ON m.id_producto = p.id_producto
      JOIN tinv_ubicacion u ON m.id_ubicacion = u.id_ubicacion
      LEFT JOIN tsec_users u_reg ON u_reg.id_user = m.id_usuario
      LEFT JOIN tinv_recepcion r ON (
        m.id_recepcion = r.id_recepcion
        OR (m.documento_tipo = 'REC' AND m.documento_folio = r.numero_folio AND m.id_empresa = r.id_empresa)
      )
      LEFT JOIN LATERAL (
        SELECT rl2.costo_unitario_base, rl2.costo_unitario_moneda
        FROM tinv_recepcion_linea rl2
        WHERE rl2.id_recepcion = r.id_recepcion AND rl2.id_producto = m.id_producto
        LIMIT 1
      ) rl ON true
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY m.id_movimiento DESC
      LIMIT ${limitVal};
    `;
    const { rows } = await this.pool.query(query, params);
    return rows;
  }

  async getBajas(empresaId = 9, filtros = {}) {
    let whereClauses = [
      'm.id_empresa = $1',
      `m.tipo_movimiento IN ('BAJA_INVENTARIO', 'BAJA_OBSOLESCENCIA')`
    ];
    const params = [empresaId];
    let paramIdx = 2;

    if (filtros.q && String(filtros.q).trim()) {
      whereClauses.push(`(
        p.sku ILIKE $${paramIdx}
        OR p.nombre ILIKE $${paramIdx}
        OR COALESCE(m.motivo_baja, '') ILIKE $${paramIdx}
        OR COALESCE(m.observaciones, '') ILIKE $${paramIdx}
        OR COALESCE(m.documento_folio, '') ILIKE $${paramIdx}
      )`);
      params.push(`%${String(filtros.q).trim()}%`);
      paramIdx++;
    }

    const query = `
      SELECT
        m.id_movimiento AS id,
        m.documento_folio,
        m.fecha_movimiento,
        p.id_producto,
        p.sku,
        p.nombre AS producto_nombre,
        p.unidad_medida_base AS uom,
        u.id_ubicacion,
        u.codigo AS ubicacion_codigo,
        ABS(m.cantidad) AS cantidad_rebajada,
        COALESCE(NULLIF(m.motivo_baja, ''), 'BAJA_FISICA') AS motivo_baja,
        m.observaciones,
        m.id_usuario,
        COALESCE(NULLIF(m.usuario_registro, ''), TRIM(CONCAT(usr.name_frst, ' ', COALESCE(usr.apellido_pat, ''))), usr.email, 'Usuario Bodega') AS usuario_nombre,
        m.costo_unitario_pmp,
        ROUND(ABS(m.cantidad) * COALESCE(m.costo_unitario_pmp, 0), 0) AS valor_total
      FROM tinv_movimiento m
      JOIN tinv_producto p ON m.id_producto = p.id_producto
      JOIN tinv_ubicacion u ON m.id_ubicacion = u.id_ubicacion
      LEFT JOIN tsec_users usr ON usr.id_user = m.id_usuario
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY m.id_movimiento DESC
      LIMIT 300;
    `;
    const { rows } = await this.pool.query(query, params);
    return rows;
  }

  async crearBaja(empresaId = 9, userId = 1, data = {}) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const idProducto = Number(data.id_producto);
      const idUbicacion = Number(data.id_ubicacion);
      const cantidad = Number(data.cantidad);
      const motivoBaja = String(data.motivo_baja || '').trim().toUpperCase();
      const observaciones = String(data.observaciones || '').trim();

      if (!idProducto) throw new Error('ID_PRODUCTO_OBLIGATORIO');
      if (!idUbicacion) throw new Error('ID_UBICACION_OBLIGATORIO');
      if (!cantidad || cantidad <= 0) throw new Error('CANTIDAD_INVALIDA');
      if (!motivoBaja) throw new Error('MOTIVO_BAJA_OBLIGATORIO');
      if (observaciones.length < 3) throw new Error('OBSERVACIONES_OBLIGATORIO');

      const { rows: stRows } = await client.query(`
        SELECT s.id_stock, s.cantidad_fisica, u.id_bodega, u.codigo AS ubicacion_codigo
        FROM tinv_stock s
        JOIN tinv_ubicacion u ON u.id_ubicacion = s.id_ubicacion
        WHERE s.id_empresa = $1 AND s.id_producto = $2 AND s.id_ubicacion = $3 AND s.estado_stock = 'LIBRE'
        FOR UPDATE OF s;
      `, [empresaId, idProducto, idUbicacion]);

      if (!stRows.length || Number(stRows[0].cantidad_fisica) < cantidad) {
        const disponible = stRows.length ? Number(stRows[0].cantidad_fisica) : 0;
        throw new Error(`STOCK_INSUFICIENTE: Disponible en casillero: ${disponible}, solicitado rebajar: ${cantidad}.`);
      }

      const st = stRows[0];
      const stockAnt = Number(st.cantidad_fisica);
      const stockPost = stockAnt - cantidad;

      await client.query(`
        UPDATE tinv_stock
        SET cantidad_fisica = $1, updated_at = NOW()
        WHERE id_stock = $2;
      `, [stockPost, st.id_stock]);

      const { rows: prodRows } = await client.query(`
        SELECT sku, nombre, costo_pmp_vigente FROM tinv_producto WHERE id_producto = $1;
      `, [idProducto]);
      const pmp = Number(prodRows[0]?.costo_pmp_vigente || 0);

      const { rows: usrRows } = await client.query(`
        SELECT TRIM(CONCAT(name_frst, ' ', COALESCE(apellido_pat, ''))) AS nombre_completo, email
        FROM tsec_users WHERE id_user = $1 LIMIT 1;
      `, [userId]);
      const nombreUsuario = (usrRows[0]?.nombre_completo || usrRows[0]?.email || 'Usuario Bodega').trim();

      const folioBaja = `BAJA-${new Date().toISOString().slice(2, 7).replace('-', '')}-${String(Math.floor(Date.now() % 10000)).padStart(4, '0')}`;

      const { rows: movRows } = await client.query(`
        INSERT INTO tinv_movimiento (
          id_empresa, id_bodega, id_producto, tipo_movimiento,
          documento_tipo, documento_folio, id_ubicacion,
          cantidad, costo_unitario_pmp, stock_anterior, stock_posterior,
          id_usuario, usuario_registro, motivo_baja, observaciones
        ) VALUES (
          $1, $2, $3, 'BAJA_INVENTARIO',
          'ACTA_BAJA', $4, $5,
          $6, $7, $8, $9,
          $10, $11, $12, $13
        ) RETURNING *;
      `, [
        empresaId, st.id_bodega, idProducto,
        folioBaja, idUbicacion,
        -cantidad, pmp, stockAnt, stockPost,
        userId, nombreUsuario, motivoBaja, observaciones
      ]);

      await client.query('COMMIT');
      return {
        ...movRows[0],
        sku: prodRows[0]?.sku,
        producto_nombre: prodRows[0]?.nombre,
        ubicacion_codigo: st.ubicacion_codigo,
        usuario_nombre: nombreUsuario
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // =========================================================================
  // 6.1. REBAJA AUTÓNOMA SIN OT (SPEC-017 §5 / REQ-1265)
  // =========================================================================

  async getRebajasSinOt(empresaId = 9, filtros = {}) {
    const whereClauses = [
      'm.id_empresa = $1',
      `m.tipo_movimiento = 'SALIDA_AUTONOMA'`,
      `m.documento_tipo = 'REBAJA_SIN_OT'`
    ];
    const params = [empresaId];
    let paramIdx = 2;

    if (filtros.categoria_consumo && filtros.categoria_consumo !== 'TODOS') {
      whereClauses.push(`m.categoria_consumo = $${paramIdx}`);
      params.push(String(filtros.categoria_consumo).trim().toUpperCase());
      paramIdx++;
    }

    if (filtros.fecha_desde) {
      whereClauses.push(`m.fecha_movimiento >= $${paramIdx}::date`);
      params.push(filtros.fecha_desde);
      paramIdx++;
    }

    if (filtros.fecha_hasta) {
      whereClauses.push(`m.fecha_movimiento < ($${paramIdx}::date + INTERVAL '1 day')`);
      params.push(filtros.fecha_hasta);
      paramIdx++;
    }

    if (filtros.q && String(filtros.q).trim()) {
      whereClauses.push(`(
        COALESCE(m.documento_folio, '') ILIKE $${paramIdx}
        OR p.sku ILIKE $${paramIdx}
        OR p.nombre ILIKE $${paramIdx}
        OR u.codigo ILIKE $${paramIdx}
        OR COALESCE(m.receptor_area_persona, '') ILIKE $${paramIdx}
        OR COALESCE(m.autorizado_por_nombre, '') ILIKE $${paramIdx}
        OR COALESCE(m.autorizado_por_correo, '') ILIKE $${paramIdx}
        OR COALESCE(m.observaciones, '') ILIKE $${paramIdx}
      )`);
      params.push(`%${String(filtros.q).trim()}%`);
      paramIdx++;
    }

    const limitVal = filtros.limit ? Math.min(2000, Math.max(1, Number(filtros.limit))) : 300;

    const query = `
      SELECT
        m.id_movimiento AS id,
        m.documento_folio,
        m.fecha_movimiento,
        p.id_producto,
        p.sku,
        p.nombre AS producto_nombre,
        COALESCE(p.unidad_medida_base, 'UN') AS uom,
        u.id_ubicacion,
        u.codigo AS ubicacion_codigo,
        ABS(m.cantidad) AS cantidad_rebajada,
        m.costo_unitario_pmp,
        ROUND(ABS(m.cantidad) * COALESCE(m.costo_unitario_pmp, 0), 0) AS valor_total,
        m.stock_anterior,
        m.stock_posterior,
        m.categoria_consumo,
        m.receptor_area_persona,
        m.autorizado_por_nombre,
        m.autorizado_por_correo,
        m.fecha_autorizacion,
        m.id_doc_autorizacion,
        f.name_doc_orig AS respaldo_nombre,
        f.mimetype AS respaldo_mimetype,
        CASE WHEN m.id_doc_autorizacion IS NOT NULL THEN '/api/archivo/ver/' || m.id_doc_autorizacion::text ELSE NULL END AS url_respaldo,
        m.observaciones,
        m.id_usuario,
        COALESCE(NULLIF(m.usuario_registro, ''), TRIM(CONCAT(usr.name_frst, ' ', COALESCE(usr.apellido_pat, ''))), usr.email, 'Usuario Bodega') AS usuario_nombre,
        EXISTS (
          SELECT 1 FROM tinv_movimiento rev
          WHERE rev.id_movimiento_reversado = m.id_movimiento
        ) AS reversado
      FROM tinv_movimiento m
      JOIN tinv_producto p ON m.id_producto = p.id_producto
      JOIN tinv_ubicacion u ON m.id_ubicacion = u.id_ubicacion
      LEFT JOIN tsec_users usr ON usr.id_user = m.id_usuario
      LEFT JOIN tfmg_file f ON f.id_doc = m.id_doc_autorizacion
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY m.id_movimiento DESC
      LIMIT ${limitVal};
    `;
    const { rows } = await this.pool.query(query, params);
    return rows;
  }

  async crearRebajaSinOt(empresaId = 9, userId = 1, userName = '', data = {}) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const rawLineas = Array.isArray(data.lineas) && data.lineas.length
        ? data.lineas
        : [{
            id_producto: data.id_producto,
            id_ubicacion: data.id_ubicacion,
            cantidad: data.cantidad,
            categoria_consumo: data.categoria_consumo
          }];

      // Orden determinista por (id_producto, id_ubicacion) para evitar deadlocks en FOR UPDATE OF s
      const lineasOrdenadas = rawLineas
        .map(l => ({
          id_producto: Number(l.id_producto),
          id_ubicacion: Number(l.id_ubicacion),
          cantidad: Number(l.cantidad),
          categoria_consumo: String(l.categoria_consumo || data.categoria_consumo || '').trim().toUpperCase()
        }))
        .sort((a, b) => (a.id_producto - b.id_producto) || (a.id_ubicacion - b.id_ubicacion));

      const idDocAutorizacion = data.id_doc_autorizacion ? Number(data.id_doc_autorizacion) : null;

      let respaldoNombre = null;
      let respaldoMimetype = null;
      if (idDocAutorizacion) {
        const { rows: docRows } = await client.query(`
          SELECT id_doc, name_doc_orig, mimetype
          FROM tfmg_file
          WHERE id_doc = $1
          LIMIT 1;
        `, [idDocAutorizacion]);
        if (!docRows.length) {
          const err = new Error('El documento de respaldo indicado (id_doc_autorizacion) no existe en tfmg_file.');
          err.statusCode = 422;
          err.code = 'DOC_AUTORIZACION_NO_EXISTE';
          throw err;
        }
        respaldoNombre = docRows[0].name_doc_orig || null;
        respaldoMimetype = docRows[0].mimetype || null;
      }

      // Validar todos los productos y bloquear todas las posiciones de stock antes de mutar
      const lineasValidadas = [];
      for (const lin of lineasOrdenadas) {
        const { rows: prodRows } = await client.query(`
          SELECT id_producto, sku, nombre, COALESCE(unidad_medida_base, 'UN') AS uom, costo_pmp_vigente
          FROM tinv_producto
          WHERE id_producto = $1 AND id_empresa = $2
          LIMIT 1;
        `, [lin.id_producto, empresaId]);
        if (!prodRows.length) {
          const err = new Error(`El producto ID ${lin.id_producto} no existe para esta empresa.`);
          err.statusCode = 422;
          err.code = 'PRODUCTO_NO_ENCONTRADO';
          throw err;
        }
        const prod = prodRows[0];
        const pmp = Number(prod.costo_pmp_vigente || 0);

        const { rows: stRows } = await client.query(`
          SELECT s.id_stock, s.cantidad_fisica, COALESCE(s.cantidad_reservada, 0) AS cantidad_reservada,
                 u.id_bodega, u.codigo AS ubicacion_codigo
          FROM tinv_stock s
          JOIN tinv_ubicacion u ON u.id_ubicacion = s.id_ubicacion
          WHERE s.id_empresa = $1
            AND s.id_producto = $2
            AND s.id_ubicacion = $3
            AND s.estado_stock = 'LIBRE'
          FOR UPDATE OF s;
        `, [empresaId, lin.id_producto, lin.id_ubicacion]);

        const stockAnt = stRows.length ? Number(stRows[0].cantidad_fisica) : 0;
        const reservado = stRows.length ? Number(stRows[0].cantidad_reservada || 0) : 0;
        const disponible = Math.max(0, stockAnt - reservado);

        if (!stRows.length || stockAnt < lin.cantidad || disponible < lin.cantidad) {
          const err = new Error(
            `STOCK_INSUFICIENTE: [${prod.sku || 'S/SKU'}] ${prod.nombre} — Disponible libre: ${disponible}, solicitado: ${lin.cantidad}.`
          );
          err.statusCode = 422;
          err.code = 'STOCK_INSUFICIENTE';
          throw err;
        }

        const st = stRows[0];
        lineasValidadas.push({
          ...lin,
          prod,
          pmp,
          st,
          stockAnt,
          stockPost: stockAnt - lin.cantidad
        });
      }

      const { rows: seqRows } = await client.query(`
        SELECT TO_CHAR(CURRENT_DATE, 'YYMM') AS yymm,
               nextval('seq_tinv_rebaja_sin_ot_folio') AS seq;
      `);
      const yymm = seqRows[0]?.yymm || new Date().toISOString().slice(2, 7).replace('-', '');
      const folio = `RSO-${yymm}-${String(seqRows[0]?.seq || 1).padStart(4, '0')}`;

      let nombreEjecutor = String(userName || '').trim();
      if (!nombreEjecutor) {
        const { rows: usrRows } = await client.query(`
          SELECT TRIM(CONCAT(name_frst, ' ', COALESCE(apellido_pat, ''))) AS nombre_completo, email
          FROM tsec_users WHERE id_user = $1 LIMIT 1;
        `, [userId]);
        nombreEjecutor = (usrRows[0]?.nombre_completo || usrRows[0]?.email || 'Usuario Bodega').trim();
      }

      const itemsCreados = [];
      let valorTotalLote = 0;

      for (const item of lineasValidadas) {
        await client.query(`
          UPDATE tinv_stock
          SET cantidad_fisica = $1, updated_at = NOW()
          WHERE id_stock = $2;
        `, [item.stockPost, item.st.id_stock]);

        const { rows: movRows } = await client.query(`
          INSERT INTO tinv_movimiento (
            id_empresa, id_bodega, id_producto, tipo_movimiento,
            documento_tipo, documento_folio, id_ubicacion,
            cantidad, costo_unitario_pmp, stock_anterior, stock_posterior,
            id_usuario, usuario_registro, observaciones,
            categoria_consumo, receptor_area_persona,
            autorizado_por_nombre, autorizado_por_correo,
            fecha_autorizacion, id_doc_autorizacion
          ) VALUES (
            $1, $2, $3, 'SALIDA_AUTONOMA',
            'REBAJA_SIN_OT', $4, $5,
            $6, $7, $8, $9,
            $10, $11, $12,
            $13, $14,
            $15, $16,
            COALESCE($17::date, CURRENT_DATE), $18
          ) RETURNING *;
        `, [
          empresaId, item.st.id_bodega, item.id_producto,
          folio, item.id_ubicacion,
          -Math.abs(item.cantidad), item.pmp, item.stockAnt, item.stockPost,
          userId, nombreEjecutor, data.observaciones,
          item.categoria_consumo, data.receptor_area_persona,
          data.autorizado_por_nombre, data.autorizado_por_correo || null,
          data.fecha_autorizacion || null, idDocAutorizacion
        ]);

        const mov = movRows[0];
        const valorLinea = Math.round(Math.abs(item.cantidad) * item.pmp);
        valorTotalLote += valorLinea;

        itemsCreados.push({
          ...mov,
          id: mov.id_movimiento,
          sku: item.prod.sku,
          producto_nombre: item.prod.nombre,
          uom: item.prod.uom,
          ubicacion_codigo: item.st.ubicacion_codigo,
          cantidad_rebajada: Math.abs(item.cantidad),
          valor_total: valorLinea,
          usuario_nombre: nombreEjecutor,
          respaldo_nombre: respaldoNombre,
          respaldo_mimetype: respaldoMimetype,
          url_respaldo: idDocAutorizacion ? `/api/archivo/ver/${idDocAutorizacion}` : null
        });
      }

      await client.query('COMMIT');
      return {
        ...itemsCreados[0],
        documento_folio: folio,
        total_lineas: itemsCreados.length,
        valor_total_lote: valorTotalLote,
        items: itemsCreados
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async reversarMovimiento(idMovimiento, empresaId = 9, supervisorId = 1, motivo = '') {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      // 1. Obtener movimiento original
      const { rows: movRows } = await client.query(`
        SELECT * FROM tinv_movimiento 
        WHERE id_movimiento = $1 AND id_empresa = $2;
      `, [idMovimiento, empresaId]);

      if (!movRows.length) throw new Error('MOVIMIENTO_NO_ENCONTRADO');
      const orig = movRows[0];

      if (orig.tipo_movimiento === 'REVERSO') throw new Error('NO_SE_PUEDE_REVERSAR_UN_REVERSO');

      // Verificar que no haya sido ya reversado
      const { rows: revCheck } = await client.query(`
        SELECT id_movimiento FROM tinv_movimiento WHERE id_movimiento_reversado = $1;
      `, [idMovimiento]);

      if (revCheck.length) throw new Error('REVERSO_YA_EJECUTADO: Este asiento ya fue anulado previamente.');

      // 2. Reversar saldo en tinv_stock (invertir signo de cantidad)
      const cantInvertida = -Number(orig.cantidad);

      const { rows: stRows } = await client.query(`
        SELECT id_stock, cantidad_fisica FROM tinv_stock
        WHERE id_empresa = $1 AND id_producto = $2 AND id_ubicacion = $3 AND estado_stock = 'LIBRE'
        FOR UPDATE;
      `, [empresaId, orig.id_producto, orig.id_ubicacion]);

      let stockAnt = 0;
      let stockPost = cantInvertida;

      if (stRows.length) {
        stockAnt = Number(stRows[0].cantidad_fisica);
        stockPost = stockAnt + cantInvertida;
        if (stockPost < 0) throw new Error('STOCK_NEGATIVO: El reverso generaría saldo negativo en bodega.');
        await client.query(`
          UPDATE tinv_stock SET cantidad_fisica = $1, updated_at = NOW() WHERE id_stock = $2;
        `, [stockPost, stRows[0].id_stock]);
      } else {
        if (stockPost < 0) throw new Error('STOCK_NEGATIVO');
        await client.query(`
          INSERT INTO tinv_stock (id_empresa, id_producto, id_ubicacion, estado_stock, cantidad_fisica, cantidad_reservada)
          VALUES ($1, $2, $3, 'LIBRE', $4, 0);
        `, [empresaId, orig.id_producto, orig.id_ubicacion, stockPost]);
      }

      // 3. Crear asiento inmutable de REVERSO
      const { rows: newMov } = await client.query(`
        INSERT INTO tinv_movimiento (
          id_empresa, tipo_movimiento, documento_tipo, documento_folio,
          id_producto, id_ubicacion, cantidad, costo_unitario_pmp,
          stock_anterior, stock_posterior, id_usuario, id_movimiento_reversado, observaciones
        ) VALUES (
          $1, 'REVERSO', 'REVERSO', $2,
          $3, $4, $5, $6,
          $7, $8, $9, $10, $11
        ) RETURNING id_movimiento;
      `, [
        empresaId, `REV-${orig.id_movimiento}`, orig.id_producto, orig.id_ubicacion,
        cantInvertida, orig.costo_unitario_pmp, stockAnt, stockPost, supervisorId,
        orig.id_movimiento, `Reverso autorizado: ${motivo || 'Corrección de registro'}`
      ]);

      await client.query('COMMIT');
      return { success: true, id_movimiento_reverso: newMov[0].id_movimiento, reversado_id: orig.id_movimiento };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  // =========================================================================
  // 7. PROCESOS DE INVENTARIO FÍSICO Y CONTEOS (INV-2026-001)
  // =========================================================================

  async getConteos(empresaId = 9) {
    const query = `
      SELECT 
        c.id_conteo AS id,
        c.codigo_proceso,
        c.descripcion,
        c.tipo_conteo,
        c.es_ciego,
        c.estado,
        c.fecha_corte,
        COUNT(cl.id_conteo_linea)::int AS total_lineas,
        COUNT(CASE WHEN cl.estado_linea IN ('DIFERENCIA', 'SOBRANTE') THEN 1 END)::int AS total_diferencias,
        COALESCE(SUM(cl.valor_diferencia), 0)::numeric AS valor_neto_diferencias
      FROM tinv_conteo c
      LEFT JOIN tinv_conteo_linea cl ON c.id_conteo = cl.id_conteo
      WHERE c.id_empresa = $1
      GROUP BY c.id_conteo
      ORDER BY c.id_conteo DESC;
    `;
    const { rows } = await this.pool.query(query, [empresaId]);
    return rows;
  }

  // =========================================================================
  // 8. TRASPASOS & TRASLADOS ENTRE BODEGAS (SPEC-094 / REQ-1066)
  // =========================================================================

  async getTraspasos(empresaId = 9) {
    const query = `
      SELECT 
        t.id_traspaso,
        t.id_empresa,
        COALESCE(t.numero_guia, 'GDI-' || LPAD(t.id_traspaso::text, 4, '0')) AS numero_guia,
        t.tipo_traspaso,
        t.id_bodega_origen,
        bo.nombre AS bodega_origen_nombre,
        bo.tipo_bodega AS bodega_origen_tipo,
        t.id_bodega_destino,
        bd.nombre AS bodega_destino_nombre,
        bd.tipo_bodega AS bodega_destino_tipo,
        t.empresa_destino_nombre,
        t.chofer_transporte,
        t.patente_transporte,
        t.estado,
        t.fecha_solicitud,
        t.fecha_recepcion,
        t.observaciones,
        t.created_at,
        COUNT(tl.id_traspaso_linea)::int AS total_lineas,
        COALESCE(SUM(tl.cantidad), 0)::numeric AS total_unidades,
        COALESCE(SUM(tl.costo_total), 0)::numeric AS valor_total_clp,
        COALESCE(
          json_agg(
            json_build_object(
              'id_traspaso_linea', tl.id_traspaso_linea,
              'id_producto', tl.id_producto,
              'sku', p.sku,
              'producto_nombre', p.nombre,
              'unidad_medida', p.unidad_medida_base,
              'cantidad', tl.cantidad,
              'costo_unitario_pmp', tl.costo_unitario_pmp,
              'costo_total', tl.costo_total,
              'id_ubicacion_origen', tl.id_ubicacion_origen,
              'codigo_ubicacion_origen', uo.codigo,
              'id_ubicacion_destino', tl.id_ubicacion_destino,
              'codigo_ubicacion_destino', ud.codigo
            ) ORDER BY tl.id_traspaso_linea ASC
          ) FILTER (WHERE tl.id_traspaso_linea IS NOT NULL),
          '[]'::json
        ) AS lineas
      FROM tinv_traspaso t
      JOIN tinv_bodega bo ON t.id_bodega_origen = bo.id_bodega
      LEFT JOIN tinv_bodega bd ON t.id_bodega_destino = bd.id_bodega
      LEFT JOIN tinv_traspaso_linea tl ON t.id_traspaso = tl.id_traspaso
      LEFT JOIN tinv_producto p ON tl.id_producto = p.id_producto
      LEFT JOIN tinv_ubicacion uo ON tl.id_ubicacion_origen = uo.id_ubicacion
      LEFT JOIN tinv_ubicacion ud ON tl.id_ubicacion_destino = ud.id_ubicacion
      WHERE t.id_empresa = $1
      GROUP BY t.id_traspaso, bo.id_bodega, bd.id_bodega
      ORDER BY t.id_traspaso DESC;
    `;
    const { rows } = await this.pool.query(query, [empresaId]);
    return rows;
  }

  async crearTraspaso(empresaId = 9, userId = 1, data = {}) {
    const {
      id_bodega_origen,
      id_bodega_destino,
      tipo_traspaso = 'INTERBODEGA',
      empresa_destino_nombre,
      chofer_transporte,
      patente_transporte,
      observaciones,
      lineas = []
    } = data;

    if (!id_bodega_origen) {
      throw new Error('Debe especificar la bodega de origen.');
    }
    if (tipo_traspaso === 'INTERBODEGA' && !id_bodega_destino) {
      throw new Error('Debe especificar la bodega de destino.');
    }
    if (tipo_traspaso === 'INTERBODEGA' && Number(id_bodega_origen) === Number(id_bodega_destino)) {
      throw new Error('La bodega de destino no puede ser igual a la bodega de origen.');
    }
    if (tipo_traspaso === 'INTEREMPRESA' && !empresa_destino_nombre) {
      throw new Error('Debe indicar el nombre de la empresa destino para traspasos interempresa.');
    }
    if (!Array.isArray(lineas) || lineas.length === 0) {
      throw new Error('Debe incluir al menos un repuesto o insumo en el traspaso.');
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      // 1. Obtener siguiente folio GDI
      const { rows: seqRows } = await client.query(`SELECT nextval('seq_tinv_traspaso_folio') AS seq;`);
      const nextSeq = seqRows[0]?.seq || Date.now();
      const numeroGuia = `GDI-${String(nextSeq).padStart(4, '0')}`;

      // 2. Insertar cabecera de tinv_traspaso
      const { rows: trpRows } = await client.query(`
        INSERT INTO tinv_traspaso (
          id_empresa, id_bodega_origen, id_bodega_destino, tipo_traspaso,
          empresa_destino_nombre, chofer_transporte, patente_transporte,
          numero_guia, estado, id_usuario_creacion, observaciones, fecha_solicitud, created_at, updated_at
        ) VALUES (
          $1, $2, $3, $4,
          $5, $6, $7,
          $8, 'EN_TRANSITO', $9, $10, NOW(), NOW(), NOW()
        ) RETURNING id_traspaso;
      `, [
        empresaId,
        id_bodega_origen,
        id_bodega_destino || null,
        tipo_traspaso,
        empresa_destino_nombre || null,
        chofer_transporte || null,
        patente_transporte || null,
        numeroGuia,
        userId,
        observaciones || null
      ]);

      const idTraspaso = trpRows[0].id_traspaso;

      // 3. Procesar cada línea: validar stock, decrementar en origen e insertar en Kardex
      for (const lin of lineas) {
        const cant = Number(lin.cantidad);
        if (!cant || cant <= 0) {
          throw new Error('La cantidad de cada ítem debe ser mayor a 0.');
        }

        // Consultar stock en casillero de origen
        const { rows: stockRows } = await client.query(`
          SELECT id_stock, cantidad_fisica, cantidad_reservada 
          FROM tinv_stock 
          WHERE id_empresa = $1 AND id_producto = $2 AND id_ubicacion = $3 AND estado_stock = 'LIBRE'
          FOR UPDATE;
        `, [empresaId, lin.id_producto, lin.id_ubicacion_origen]);

        if (!stockRows.length || Number(stockRows[0].cantidad_fisica) < cant) {
          const disponible = stockRows.length ? Number(stockRows[0].cantidad_fisica) : 0;
          throw new Error(`Stock insuficiente para el producto ID ${lin.id_producto} en el casillero de origen seleccionado. Disponible: ${disponible}, Solicitado: ${cant}`);
        }

        const stockAnt = Number(stockRows[0].cantidad_fisica);
        const stockPost = stockAnt - cant;

        // Decrementar stock origen
        await client.query(`
          UPDATE tinv_stock 
          SET cantidad_fisica = cantidad_fisica - $1, updated_at = NOW()
          WHERE id_stock = $2;
        `, [cant, stockRows[0].id_stock]);

        // Obtener PMP del producto
        const { rows: prodRows } = await client.query(`
          SELECT sku, nombre, costo_pmp_vigente 
          FROM tinv_producto 
          WHERE id_producto = $1;
        `, [lin.id_producto]);

        const pmp = Number(prodRows[0]?.costo_pmp_vigente || 0);
        const costoTotal = Math.round(pmp * cant);

        // Insertar en tinv_traspaso_linea
        await client.query(`
          INSERT INTO tinv_traspaso_linea (
            id_traspaso, id_producto, id_ubicacion_origen, cantidad,
            costo_unitario_pmp, costo_total, created_at
          ) VALUES (
            $1, $2, $3, $4,
            $5, $6, NOW()
          );
        `, [idTraspaso, lin.id_producto, lin.id_ubicacion_origen, cant, pmp, costoTotal]);

        // Asiento Kardex SALIDA_TRASPASO
        await client.query(`
          INSERT INTO tinv_movimiento (
            id_empresa, tipo_movimiento, documento_tipo, documento_folio,
            id_producto, id_ubicacion, cantidad, costo_unitario_pmp,
            stock_anterior, stock_posterior, id_usuario, observaciones
          ) VALUES (
            $1, 'SALIDA_TRASPASO', 'GDI', $2,
            $3, $4, $5, $6,
            $7, $8, $9, $10
          );
        `, [
          empresaId,
          numeroGuia,
          lin.id_producto,
          lin.id_ubicacion_origen,
          -cant,
          pmp,
          stockAnt,
          stockPost,
          userId,
          `Despacho GDI ${numeroGuia} (${tipo_traspaso})`
        ]);
      }

      await client.query('COMMIT');
      return { success: true, id_traspaso: idTraspaso, numero_guia: numeroGuia };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async recepcionarTraspaso(idTraspaso, empresaId = 9, userId = 1, data = {}) {
    const { lineas_recepcion = [], observaciones } = data;

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      // 1. Obtener traspaso
      const { rows: trpRows } = await client.query(`
        SELECT * FROM tinv_traspaso 
        WHERE id_traspaso = $1 AND id_empresa = $2
        FOR UPDATE;
      `, [idTraspaso, empresaId]);

      if (!trpRows.length) {
        throw new Error('Traspaso no encontrado.');
      }

      const traspaso = trpRows[0];
      if (traspaso.estado === 'RECIBIDO') {
        throw new Error('Este traspaso ya fue recibido y completado previamente.');
      }

      // 2. Obtener líneas del traspaso
      const { rows: linRows } = await client.query(`
        SELECT tl.*, p.sku, p.nombre
        FROM tinv_traspaso_linea tl
        JOIN tinv_producto p ON tl.id_producto = p.id_producto
        WHERE tl.id_traspaso = $1;
      `, [idTraspaso]);

      if (!linRows.length) {
        throw new Error('El traspaso no contiene líneas para recepcionar.');
      }

      // 3. Procesar cada línea: incrementar stock en destino y registrar Kardex
      for (const lin of linRows) {
        const matchingRec = lineas_recepcion.find(r => Number(r.id_traspaso_linea) === Number(lin.id_traspaso_linea));
        const idUbicacionDestino = matchingRec?.id_ubicacion_destino || lin.id_ubicacion_destino;

        if (!idUbicacionDestino) {
          throw new Error(`Debe asignar un casillero de ubicación de destino para el producto [${lin.sku}] ${lin.nombre}.`);
        }

        // Actualizar línea con ubicación destino definitiva
        await client.query(`
          UPDATE tinv_traspaso_linea 
          SET id_ubicacion_destino = $1 
          WHERE id_traspaso_linea = $2;
        `, [idUbicacionDestino, lin.id_traspaso_linea]);

        const cant = Number(lin.cantidad);

        // Upsert en tinv_stock para destino
        const { rows: stRows } = await client.query(`
          SELECT id_stock, cantidad_fisica 
          FROM tinv_stock 
          WHERE id_empresa = $1 AND id_producto = $2 AND id_ubicacion = $3 AND estado_stock = 'LIBRE'
          FOR UPDATE;
        `, [empresaId, lin.id_producto, idUbicacionDestino]);

        let stockAnt = 0;
        let stockPost = cant;

        if (stRows.length) {
          stockAnt = Number(stRows[0].cantidad_fisica);
          stockPost = stockAnt + cant;
          await client.query(`
            UPDATE tinv_stock 
            SET cantidad_fisica = cantidad_fisica + $1, updated_at = NOW()
            WHERE id_stock = $2;
          `, [cant, stRows[0].id_stock]);
        } else {
          await client.query(`
            INSERT INTO tinv_stock (id_empresa, id_producto, id_ubicacion, estado_stock, cantidad_fisica, cantidad_reservada, updated_at)
            VALUES ($1, $2, $3, 'LIBRE', $4, 0, NOW());
          `, [empresaId, lin.id_producto, idUbicacionDestino, cant]);
        }

        // Asiento Kardex ENTRADA_TRASPASO
        await client.query(`
          INSERT INTO tinv_movimiento (
            id_empresa, tipo_movimiento, documento_tipo, documento_folio,
            id_producto, id_ubicacion, cantidad, costo_unitario_pmp,
            stock_anterior, stock_posterior, id_usuario, observaciones
          ) VALUES (
            $1, 'ENTRADA_TRASPASO', 'GDI', $2,
            $3, $4, $5, $6,
            $7, $8, $9, $10
          );
        `, [
          empresaId,
          traspaso.numero_guia,
          lin.id_producto,
          idUbicacionDestino,
          cant,
          lin.costo_unitario_pmp,
          stockAnt,
          stockPost,
          userId,
          `Recepción conforme GDI ${traspaso.numero_guia} (${traspaso.tipo_traspaso})`
        ]);
      }

      // 4. Actualizar estado del traspaso a RECIBIDO
      await client.query(`
        UPDATE tinv_traspaso 
        SET estado = 'RECIBIDO', 
            fecha_recepcion = NOW(), 
            id_usuario_recepcion = $1, 
            observaciones = COALESCE($2, observaciones),
            updated_at = NOW()
        WHERE id_traspaso = $3;
      `, [userId, observaciones || null, idTraspaso]);

      await client.query('COMMIT');
      return { success: true, id_traspaso: idTraspaso, estado: 'RECIBIDO' };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}

module.exports = new InventarioModel();
