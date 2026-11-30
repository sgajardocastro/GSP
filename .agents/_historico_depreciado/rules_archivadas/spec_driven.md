# 📐 Reglas Metodológicas: Spec-Driven Development y Gobernanza de Especificación Única por Dominio

## 1. El Estándar Spec-Driven (Inviolable)
- La especificación técnica es el **contrato vinculante único** del software.
- Queda terminantemente prohibido escribir o modificar código sin haber leído y actualizado antes la Especificación Maestra del dominio intervenido.

---

## 2. Regla Inquebrantable: "1 Dominio = 1 Especificación Maestra Viva (Cero Proliferación de Parches)"
1. **Prohibición Absoluta de Crear Nuevas Specs por Incidente o Cambio Evolutivo:**
   - Está **TERMINANTEMENTE PROHIBIDO** crear un nuevo archivo `NNN_hotfix_..._spec.md` o `NNN_mejora_..._spec.md` cada vez que se corrige, extiende o refactoriza un módulo existente.
   - Crear múltiples archivos de especificación para un mismo dominio genera contradicciones entre versiones, lectura parcial por parte de agentes/subagentes y regresiones funcionales graves.
2. **Obligación de Actualizar y Consolidar la Spec Maestra del Dominio:**
   - Antes de especificar cualquier requerimiento, el agente **DEBE buscar en `.agents/specs/` si ya existe una Especificación Maestra para ese dominio** y **actualizar ese mismo documento en su lugar**, reemplazando las reglas obsoletas por las vigentes (sin dejar reglas contradictorias adentro).
   - Solo se autoriza crear un archivo nuevo en `.agents/specs/` cuando nace un **dominio funcional completamente nuevo** que no existía en el producto.
   - Si se detectan múltiples specs históricas de un mismo dominio, el agente tiene la obligación de fusionarlas en la Spec Maestra del dominio y mover las antiguas a `.agents/specs/_historico_depreciado/`.
3. **Mapa Oficial de Especificaciones Maestras por Dominio Activo:**
   - **Preventa Comercial, Estructurador y Handoff OT:** `16_crm_gestor_oportunidades_y_pipeline_spec.md` + `130_remediacion_relacional_y_motor_unico_valorizacion_e2e_spec.md`
   - **Asignación Relacional de Recursos (`tpry_rel_equipo`, `tpry_rel_persona`) y Kanban:** `22_asignacion_recursos_db_spec.md` + `143_ssot_relacional_recursos_operativos_kanban_spec.md`
   - **Report Diario de Faena (PWA, Validación PMO, Reenumeración y Despacho Cliente):** `88_jornada_canonica_report_diario_spec.md` + `140_despacho_omnicanal_report_diario_cliente_email_y_wsp_spec.md`
   - **Informe de Término de Servicio (ITS) y Manejo de Borradores/Cierre OT:** `46_informe_termino_servicio_its_spec.md` + `142_manejo_borradores_its_y_anulacion_reports_pmo_spec.md`
   - **Estados de Pago (EDP), Carátula Web, PDF Oficial y Facturación DTE Laudus (UNIFICADA):** **`38_liquidacion_edp_y_facturacion_spec.md`** *(Única spec vigente de EDP; absorbe y reemplaza `13, 27-EDP, 40, 57-EDP, 59, 62, 99-EDP, 103, 126, 127, 139, 141`)*.
   - **Perspectiva Contabilidad, Cierre Mensual Horas RRHH (Excel Omar) y Anexos RH (`LG-Storage`):** `105_reportes_contabilidad_horas_combustible_y_bodega_spec.md`

---

## 3. Checklist E2E Obligatorio Dentro de Toda Especificación (Cero Cables Sueltos)
Ninguna especificación se considera válida ni lista para codificar si omite cualquiera de los **5 eslabones** de cada campo o regla de negocio:
1. **Captura en UI (Input):** En qué vista/modal se ingresa o edita, quién tiene permiso (RBAC) y qué validaciones bloqueantes aplica.
2. **Contrato API (Payload):** Qué endpoint recibe/retorna el campo exacto.
3. **Persistencia Relacional en PostgreSQL:** En qué tabla y columna exacta vive (`sch_leangsp` / `sch_leangsp_prod`), garantizando que ningún paso posterior (como una firma FES) sobrescriba o borre el dato con textos genéricos.
4. **Visualización Interna en Consola Web:** Dónde y cómo lo ven los roles internos de San Pablo (PMO, Operaciones, Contabilidad, Comercial).
5. **Salida en Documentos Oficiales PDF / Correo / WhatsApp:** Dónde y cómo se imprime exactamente en el PDF oficial (`wkhtmltopdf`) y notificaciones de cara al cliente mandante y a San Pablo.

---

## 4. Formularios Dinámicos (`modelo_surveys_leanglobal.md`)
- Todo formulario dinámico PWA consume la estructura oficial:
  - Propiedades obligatorias por campo: `type`, `label`, `posicion`, `nullable`.
  - Opciones parametrizadas: `values.options` con formato `{ "value": "KEY", "label": "Label Visual" }`.
  - Posicionamiento secuencial desde `1` tanto en segmentos como en atributos.

---

## 5. Protocolo de Ejecución
1. **Auditar Spec Maestra Primero:** Leer la Spec Maestra del dominio y verificar los 5 eslabones del cambio.
2. **Actualizar la Spec Maestra y Validar con el Usuario:** Presentar el cambio sobre la Spec Maestra única antes de tocar código.
3. **Instruir a Subagentes / Swarm con Ruta Única:** Todo brief de Swarm o subagente **debe citar explícitamente el único archivo Maestro de Spec del dominio**, prohibiéndoles consultar specs depreciadas.
4. **Prohibición de Alucinación:** Cero campos inventados o asumidos; ante ambigüedad, detenerse y preguntar al usuario.
