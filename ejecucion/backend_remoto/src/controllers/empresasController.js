const pool = require("../config/postgresPool");

exports.getEmpresas = async (req, res) => {
  try {
    const { search, externo, id } = req.query;
    let query = `SELECT * FROM tpar_empresas WHERE 1=1`;
    const values = [];
    let paramIndex = 1;

    if (id) {
      query += ` AND id_empresa = $${paramIndex++}`;
      values.push(Number(id));
    }

    if (externo !== undefined) {
      query += ` AND flag_externo = $${paramIndex++}`;
      values.push(externo === 'true');
    }

    if (search) {
      const cleanSearch = search.replace(/\./g, '');
      query += ` AND (rut_empresa LIKE $${paramIndex} OR razon_social ILIKE $${paramIndex} OR name_empresa ILIKE $${paramIndex})`;
      values.push(`%${cleanSearch}%`);
      paramIndex++;
    }

    query += ` ORDER BY id_empresa ASC`;

    if (search) {
      query += ` LIMIT 20`;
    }

    const { rows } = await pool.query(query, values);
    res.status(200).json(rows);
  } catch (error) {
    console.error("Error getEmpresas:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.createEmpresa = async (req, res) => {
  try {
    const {
      rut_empresa,
      razon_social,
      name_empresa,
      giro,
      direccion,
      fono_contacto,
      flag_externo,
      region_facturacion,
      comuna_facturacion,
      direccion_facturacion
    } = req.body;

    const finalName = name_empresa || razon_social;

    const query = `
      INSERT INTO tpar_empresas (
        rut_empresa, razon_social, name_empresa, 
        giro, direccion, fono_contacto, flag_externo,
        region_facturacion, comuna_facturacion, direccion_facturacion, json_field
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *;
    `;
    const values = [
      rut_empresa || null,
      razon_social || null,
      finalName || null,
      giro || null,
      direccion || null,
      fono_contacto || null,
      flag_externo !== undefined ? flag_externo : false,
      region_facturacion || null,
      comuna_facturacion || null,
      direccion_facturacion || null,
      req.body.json_field || null
    ];

    const { rows } = await pool.query(query, values);
    res.status(201).json(rows[0]);
  } catch (error) {
    console.error("Error createEmpresa:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.updateEmpresa = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      rut_empresa,
      razon_social,
      name_empresa,
      giro,
      direccion,
      fono_contacto,
      flag_externo,
      region_facturacion,
      comuna_facturacion,
      direccion_facturacion,
      json_field
    } = req.body;

    const finalName = name_empresa || razon_social;

    const query = `
      UPDATE tpar_empresas SET
        rut_empresa = $1,
        razon_social = $2,
        name_empresa = $3,
        giro = $4,
        direccion = $5,
        fono_contacto = $6,
        flag_externo = $7,
        region_facturacion = $8,
        comuna_facturacion = $9,
        direccion_facturacion = $10,
        json_field = (COALESCE(json_field::jsonb, '{}'::jsonb) || COALESCE($11::jsonb, '{}'::jsonb))::json
      WHERE id_empresa = $12
      RETURNING *;
    `;
    const mergedJsonPayload = (json_field && typeof json_field === 'object')
      ? JSON.stringify(json_field)
      : (typeof json_field === 'string' && json_field.trim() ? json_field : null);
    const values = [
      rut_empresa || null,
      razon_social || null,
      finalName || null,
      giro || null,
      direccion || null,
      fono_contacto || null,
      flag_externo !== undefined ? flag_externo : false,
      region_facturacion || null,
      comuna_facturacion || null,
      direccion_facturacion || null,
      mergedJsonPayload,
      Number(id)
    ];

    const { rows } = await pool.query(query, values);
    if (rows.length === 0) {
      return res.status(404).json({ error: "Empresa no encontrada" });
    }
    res.status(200).json(rows[0]);
  } catch (error) {
    console.error("Error updateEmpresa:", error);
    res.status(500).json({ error: error.message });
  }
};

exports.deleteEmpresa = async (req, res) => {
  try {
    const idEmpresa = Number(req.params.id);
    if (!Number.isInteger(idEmpresa) || idEmpresa <= 0) {
      return res.status(400).json({ error: "ID de empresa inválido" });
    }

    const refs = await pool.query(
      `SELECT
        (SELECT COUNT(*)::int FROM tpry_proyecto WHERE id_empresa_cliente = $1) AS proyectos,
        (SELECT COUNT(*)::int FROM tsrv_survey WHERE id_empresa_cliente = $1) AS surveys,
        (SELECT COUNT(*)::int FROM tequ_equipo WHERE id_empresa = $1) AS equipos,
        (SELECT COUNT(*)::int FROM tsec_certificados_persona WHERE id_empresa = $1) AS certificados`,
      [idEmpresa]
    );
    const c = refs.rows[0];
    if (c.proyectos > 0 || c.surveys > 0 || c.equipos > 0 || c.certificados > 0) {
      return res.status(409).json({
        error: `No se puede eliminar la empresa porque tiene registros vinculados (proyectos: ${c.proyectos}, visitas/surveys: ${c.surveys}, equipos: ${c.equipos}, certificados: ${c.certificados}).`
      });
    }

    const query = `DELETE FROM tpar_empresas WHERE id_empresa = $1 RETURNING *;`;
    const { rows } = await pool.query(query, [idEmpresa]);
    if (rows.length === 0) {
      return res.status(404).json({ error: "Empresa no encontrada" });
    }
    res.status(200).json(rows[0]);
  } catch (error) {
    console.error("Error deleteEmpresa:", error);
    res.status(500).json({ error: error.message });
  }
};
