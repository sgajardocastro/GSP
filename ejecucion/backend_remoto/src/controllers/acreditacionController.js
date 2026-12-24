const acreditacionModel = require('../models/acreditacionModel');

exports.getAcreditacionesKanban = async (req, res) => {
  try {
    const data = await acreditacionModel.getAcreditacionesKanban();
    res.status(200).json(data);
  } catch (error) {
    console.error("[ACREDITACION] Error obteniendo kanban:", error.message);
    res.status(500).json({ message: "Error al obtener acreditaciones", error: error.message });
  }
};

exports.getPersonalAcreditacion = async (req, res) => {
  try {
    const q = req.query.q || req.query.query || '';
    const data = await acreditacionModel.getPersonalAcreditacion(q);
    res.status(200).json({ status: "success", data });
  } catch (error) {
    console.error("[ACREDITACION] Error obteniendo personal:", error.message);
    res.status(500).json({ message: "Error al obtener personal de acreditación", error: error.message });
  }
};

exports.getPersonalDetail = async (req, res) => {
  try {
    const { id } = req.params;
    const data = await acreditacionModel.getPersonalDetail(id);
    if (!data) {
      return res.status(404).json({ message: "Trabajador no encontrado" });
    }
    res.status(200).json({ status: "success", data });
  } catch (error) {
    console.error("[ACREDITACION] Error obteniendo detalle de personal:", error.message);
    res.status(500).json({ message: "Error al obtener detalle de personal", error: error.message });
  }
};

exports.getPersonalByRut = async (req, res) => {
  try {
    const { rut } = req.params;
    const data = await acreditacionModel.getPersonalByRut(rut);
    if (!data) {
      return res.status(404).json({ message: "Trabajador no encontrado" });
    }
    res.status(200).json({ status: "success", data });
  } catch (error) {
    console.error("[ACREDITACION] Error obteniendo personal por RUT:", error.message);
    res.status(500).json({ message: "Error al obtener personal por RUT", error: error.message });
  }
};

exports.updatePersonalDetail = async (req, res) => {
  try {
    const { id } = req.params;
    const data = await acreditacionModel.updatePersonalDetail(id, req.body);
    res.status(200).json({ status: "success", data });
  } catch (error) {
    console.error("[ACREDITACION] Error actualizando personal:", error.message);
    const status = (error && (error.statusCode === 409 || error.code === '23505')) ? 409 : 500;
    const msg = error?.code === '23505' ? 'El correo o RUT ingresado ya pertenece a otro usuario activo.' : error.message;
    res.status(status).json({ message: msg, error: msg });
  }
};

exports.addPersonalCertificado = async (req, res) => {
  try {
    const { id } = req.params;
    const cert = await acreditacionModel.addPersonalCertificado(id, req.body);
    res.status(201).json({ status: "success", data: cert });
  } catch (error) {
    console.error("[ACREDITACION] Error vinculando certificado:", error.message);
    res.status(500).json({ message: "Error al vincular certificado", error: error.message });
  }
};

exports.getDetalleAcreditacion = async (req, res) => {
  try {
    const { id } = req.params;
    const data = await acreditacionModel.getDetalleAcreditacion(id);
    if (!data) {
      return res.status(404).json({ message: "Acreditación no encontrada" });
    }
    res.status(200).json(data);
  } catch (error) {
    console.error("[ACREDITACION] Error obteniendo detalle:", error.message);
    res.status(500).json({ message: "Error al obtener detalle de acreditación", error: error.message });
  }
};

exports.subirDocumento = async (req, res) => {
  try {
    const { id_acreditacion_doc, id_doc } = req.body;
    if (!id_acreditacion_doc || !id_doc) {
      return res.status(400).json({ message: "id_acreditacion_doc e id_doc son requeridos" });
    }
    const doc = await acreditacionModel.subirDocumento(id_acreditacion_doc, id_doc);
    res.status(200).json({ message: "Documento subido correctamente", documento: doc });
  } catch (error) {
    console.error("[ACREDITACION] Error al subir documento:", error.message);
    res.status(500).json({ message: "Error al subir documento", error: error.message });
  }
};

exports.auditarDocumento = async (req, res) => {
  try {
    const { id_acreditacion_doc } = req.params;
    const { estado_doc, observacion_analista, id_user_analista } = req.body;

    if (!['APROBADO', 'RECHAZADO'].includes(estado_doc)) {
      return res.status(400).json({ message: "estado_doc debe ser APROBADO o RECHAZADO" });
    }

    const doc = await acreditacionModel.auditarDocumento(
      id_acreditacion_doc,
      estado_doc,
      observacion_analista,
      id_user_analista || req.user?.id_user
    );

    res.status(200).json({ message: `Documento ${estado_doc.toLowerCase()} por Analista de Gestión`, documento: doc });
  } catch (error) {
    console.error("[ACREDITACION] Error auditando documento:", error.message);
    res.status(500).json({ message: "Error al auditar documento", error: error.message });
  }
};

exports.getTiposCertificadoPersona = async (req, res) => {
  try {
    const data = await acreditacionModel.getTiposCertificadoPersona();
    res.status(200).json({ status: "success", data });
  } catch (error) {
    console.error("[ACREDITACION] Error obteniendo tipos:", error.message);
    res.status(500).json({ message: "Error al obtener tipos", error: error.message });
  }
};

exports.deleteCertificado = async (req, res) => {
  try {
    const { id, id_cert } = req.params;
    const success = await acreditacionModel.deleteCertificado(id, id_cert);
    if (!success) {
      return res.status(404).json({ message: "Certificado no encontrado" });
    }
    res.status(200).json({ status: "success", message: "Certificado eliminado correctamente" });
  } catch (error) {
    console.error("[ACREDITACION] Error eliminando certificado:", error.message);
    res.status(500).json({ message: "Error al eliminar certificado", error: error.message });
  }
};

exports.getDocumentosEmpresa = async (req, res) => {
  try {
    const { id_empresa } = req.params;
    const data = await acreditacionModel.getDocumentosEmpresa(id_empresa);
    res.status(200).json({ status: "success", data });
  } catch (error) {
    console.error("[ACREDITACION] Error obteniendo documentos empresa:", error.message);
    res.status(500).json({ message: "Error al obtener documentos de la empresa", error: error.message });
  }
};

exports.subirDocumentoEmpresa = async (req, res) => {
  try {
    const { id_empresa } = req.params;
    const { id_doc, id_user } = req.body;
    if (!id_doc) {
      return res.status(400).json({ message: "id_doc es requerido" });
    }
    const data = await acreditacionModel.subirDocumentoEmpresa({
      id_empresa,
      id_doc,
      id_user: id_user || req.user?.id_user
    });
    res.status(201).json({ status: "success", message: "Documento institucional vinculado correctamente", data });
  } catch (error) {
    console.error("[ACREDITACION] Error subiendo documento empresa:", error.message);
    res.status(500).json({ message: "Error al vincular documento de empresa", error: error.message });
  }
};

exports.eliminarDocumentoEmpresa = async (req, res) => {
  try {
    const { id_empresa, id_doc } = req.params;
    const success = await acreditacionModel.eliminarDocumentoEmpresa(id_doc, id_empresa);
    if (!success) {
      return res.status(404).json({ message: "Documento de empresa no encontrado" });
    }
    res.status(200).json({ status: "success", message: "Documento eliminado correctamente" });
  } catch (error) {
    console.error("[ACREDITACION] Error eliminando documento empresa:", error.message);
    res.status(500).json({ message: "Error al eliminar documento de empresa", error: error.message });
  }
};

// REQ-997 / Caso 1: Enrolamiento rápido de personal o rigger externo de faena
exports.crearPersonalExterno = async (req, res) => {
  try {
    const { nombre, rut, movil, email, empresa_proveedora, cargo } = req.body;
    if (!nombre || !nombre.trim()) {
      return res.status(400).json({ status: "error", message: "El nombre completo es obligatorio." });
    }
    const nuevo = await acreditacionModel.crearPersonalExterno({
      nombre,
      rut,
      movil,
      email,
      empresa_proveedora,
      cargo: cargo || 'Rigger'
    });
    res.status(201).json({ status: "success", message: "Personal externo enrolado exitosamente", data: nuevo });
  } catch (error) {
    console.error("[ACREDITACION] Error creando personal externo:", error.message);
    const status = (error && (error.statusCode === 409 || error.code === '23505')) ? 409 : 500;
    const msg = error?.code === '23505' ? 'El correo o RUT ingresado ya pertenece a otro usuario activo.' : error.message;
    res.status(status).json({ status: "error", message: msg, error: msg });
  }
};

