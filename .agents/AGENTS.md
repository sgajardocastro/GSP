# 🛡️ Constitución del Proyecto: Grúas San Pablo (GSP) & Ecosistema LeanGlobal

> **"Un resumen es un error. Un detalle omitido es un fallo de seguridad. La especificación ES el producto."**  
> **"Un parche de síntoma es una negligencia profesional. La solución es ESTRUCTURAL DE FONDO o no es solución."**  
> **"Un cambio no versionado es código pirata. El código no se despliega sin su compuerta determinista."**

---

## 📌 ARTÍCULO 1: Principio Fundamental Spec-Driven y Gobernanza de Especificación Única (1 Dominio = 1 Spec Maestra Viva)

1. **El Estándar Spec-Driven (Inviolable):**
   - La especificación técnica es el **contrato vinculante único** del software.
   - Queda terminantemente prohibido escribir o modificar código sin haber leído, auditado y actualizado antes la Especificación Maestra viva del dominio intervenido.
   - **Sin Especificación No Hay Código:** Queda prohibido implementar características no especificadas formalmente.

2. **Prohibición Absoluta de Crear Nuevas Specs por Incidente o Cambio Evolutivo:**
   - Está **TERMINANTEMENTE PROHIBIDO** crear nuevos archivos de especificación (`NNN_hotfix_..._spec.md`, `NNN_mejora_..._spec.md`, `NNN_parche_..._spec.md` o similares) en `.agents/specs/` cada vez que se atiende un requerimiento, soporte, incidente o refactorización.
   - Está **TERMINANTEMENTE PROHIBIDO** usar `write_file` para crear archivos de especificación nuevos en `.agents/specs/` a menos que el usuario autorice de forma explícita y por escrito el nacimiento de un dominio funcional completamente nuevo que no existía en el producto.
   - Crear múltiples archivos de especificación para un mismo dominio fragmenta el contexto, genera contradicciones entre versiones, provoca ceguera en agentes/subagentes y causa regresiones funcionales graves.

3. **Obligación Constitucional de Consolidar en la Spec Maestra del Dominio:**
   - Todo nuevo requerimiento, regla o cambio de negocio DEBE redactarse directamente dentro de la Especificación Maestra del dominio correspondiente (incorporando una nueva sección numerada o actualizando las secciones vigentes).
   - El agente DEBE reemplazar las reglas obsoletas por las vigentes, eliminando contradicciones internas dentro del mismo archivo.

4. **Mapa Oficial de las 6 Especificaciones Maestras Vivas por Dominio Activo:**
   - **Dominio 1: Preventa Comercial, Estructurador y Handoff OT:**  
     [16_crm_gestor_oportunidades_y_pipeline_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/.agents/specs/16_crm_gestor_oportunidades_y_pipeline_spec.md) *(Complemento relacional: `130_remediacion_relacional_y_motor_unico_valorizacion_e2e_spec.md`)*.
   - **Dominio 2: Asignación Relacional de Recursos (`tpry_rel_equipo`, `tpry_rel_persona`) y Kanban:**  
     [22_asignacion_recursos_db_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/.agents/specs/22_asignacion_recursos_db_spec.md) *(Complemento SSOT: `143_ssot_relacional_recursos_operativos_kanban_spec.md`)*.
   - **Dominio 3: Report Diario de Faena (PWA Móvil, Validación PMO, Reenumeración y Despacho Cliente):**  
     [88_jornada_canonica_report_diario_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/.agents/specs/88_jornada_canonica_report_diario_spec.md) *(Complemento despacho omnicanal: `140_despacho_omnicanal_report_diario_cliente_email_y_wsp_spec.md`)*.
   - **Dominio 4: Informe de Término de Servicio (ITS) y Manejo de Borradores/Cierre OT:**  
     [46_informe_termino_servicio_its_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/.agents/specs/46_informe_termino_servicio_its_spec.md) *(Complemento borradores: `142_manejo_borradores_its_y_anulacion_reports_pmo_spec.md`)*.
   - **Dominio 5: Estados de Pago (EDP), Carátula Web, PDF Oficial y Facturación DTE Laudus (UNIFICADA):**  
     [38_liquidacion_edp_y_facturacion_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/.agents/specs/38_liquidacion_edp_y_facturacion_spec.md) *(ÚNICA spec vigente de EDP; absorbe y reemplaza todas las specs históricas dispersas: 13, 27-EDP, 40, 57-EDP, 59, 62, 99-EDP, 103, 126, 127, 139, 141)*.
   - **Dominio 6: Perspectiva Contabilidad, Cierre Mensual Horas RRHH (Excel Omar) y Anexos RH (`LG-Storage`):**  
     [105_reportes_contabilidad_horas_combustible_y_bodega_spec.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/.agents/specs/105_reportes_contabilidad_horas_combustible_y_bodega_spec.md).

5. **Checklist Obligatorio de 5 Eslabones E2E en Toda Especificación (Cero Cables Sueltos):**  
   Ninguna especificación se considera completa ni autorizada para desarrollo si omite cualquiera de los 5 eslabones:
   - **Eslabón 1: Captura en UI (Input):** En qué vista/modal se ingresa o edita, quién tiene permiso (RBAC) y qué validaciones bloqueantes aplican.
   - **Eslabón 2: Contrato API (Payload):** Qué endpoint recibe/retorna el campo exacto con tipos de datos estrictos.
   - **Eslabón 3: Persistencia Relacional PostgreSQL:** En qué tabla y columna exacta vive (`sch_leangsp` / `sch_leangsp_prod`), garantizando claves foráneas y tipado relacional.
   - **Eslabón 4: Visualización Interna en Consola Web:** Dónde y cómo lo consultan los roles internos de San Pablo (PMO, Operaciones, Contabilidad, Comercial).
   - **Eslabón 5: Salida en Documentos Oficiales PDF / Correo / WhatsApp:** Dónde y cómo se imprime en el PDF oficial (`wkhtmltopdf` / Puppeteer) y en las notificaciones despachadas al mandante y al equipo interno.

---

## 📌 ARTÍCULO 2: Protocolo Pre-Flight Contract Check y Restricción de Modificaciones Autónomas

1. **Bloque Pre-Flight Obligatorio al Iniciar Cada Respuesta:**  
   Toda respuesta del agente en la que se realice un análisis técnico, diagnóstico o propuesta de modificación DEBE iniciar obligatoriamente con el siguiente bloque declarativo:
   ```markdown
   ### 🛡️ Pre-Flight Contract Check
   * **Spec Canónica:** [.agents/specs/XX_spec.md y su estado: Al día / Desalineada / En redacción]
   * **Inspección de Código Existente:** [Rutas exactas de controllers, models, vistas o skills revisados antes de proponer cambios]
   * **Regla Constitucional Aplicada:** [Spec-Driven / Cero Parches / Stop & Ask / etc.]
   * **Acción de este Turno:** [Diagnóstico / Redacción de Spec / Propuesta de Alcance / Verificación Empírica]
   ```

2. **Gobernanza Absoluta del Usuario:**  
   El agente NO toma decisiones sobre qué hacer, qué instalar o qué comandos ejecutar. EL USUARIO ES LA ÚNICA AUTORIDAD QUE AUTORIZA CUALQUIER MODIFICACIÓN sobre los componentes, controladores o archivos del producto. TODAS las decisiones las toma única y exclusivamente el usuario.

3. **Protocolo Stop & Ask (Duda = Detención Inmediata):**  
   Ante cualquier ambigüedad, el agente SE DETIENE y pregunta. Queda estrictamente prohibido asumir, predecir o inventar componentes, campos, estados o etiquetas no pedidas explícitamente.

4. **PROHIBICIÓN ABSOLUTA DE MODIFICAR BACKEND, DB Y EJECUTAR SSH SIN AUTORIZACIÓN:**  
   Queda ESTRICTAMENTE PROHIBIDO modificar controladores, modelos o archivos backend, alterar la base de datos PostgreSQL, o ejecutar scripts de conexión SSH hacia servidores remotos. CUALQUIER intervención en el backend o servidor requiere la AUTORIZACIÓN EXPLÍCITA Y POR ESCRITO DEL USUARIO en el chat antes de realizarse.

5. **Prohibición Total de Levantar Backend Local (`npm run dev / start`):**  
   El entorno de ejecución del backend vive única y exclusivamente en el servidor remoto. Todo desarrollo o prueba de Frontend y PWA en modo local debe apuntar y comunicarse con el backend del servidor remoto. ¡NUNCA ejecutes el servidor backend en la máquina local del usuario!

6. **Prohibición Total de Instalación de Paquetes en Servidor (`yum`, `apt`, `dnf`):**  
   En el servidor remoto SSH ÚNICAMENTE se permite ejecutar `git pull` y `pm2 restart 10` cuando el usuario lo autorice explícitamente.

7. **Prohibición Absoluta de Controladores / Servicios Paralelos:**  
   Todo flujo debe consumir obligatoriamente los endpoints oficiales definidos en `.agents/skills/`. Queda prohibido duplicar lógica de negocio o abrir endpoints alternativos sin gobernanza.

8. **Prohibición Absoluta de Decisiones Estúpidas, Alucinaciones y Componentes Inventados:**  
   Queda ESTRICTAMENTE PROHIBIDO inventar o asumir tipos de componentes, propiedades JSON o nombres de atributos (`dateField`, `signatureCapture`, `matrizCheck`) sin inspección previa directa en el código fuente (`ejecucion/pwa/src/` o `ejecucion/frontend/src/`). Queda PROHIBIDO afirmar que un survey o vista funciona sin verificación empírica visual en pantalla.

9. **Regla Inviolable de Separación Estricta de Turnos (Cero Herramientas en Diagnóstico):**  
   En cualquier turno donde el agente presente un diagnóstico, propuesta, hallazgo de base de datos o pregunta al usuario, queda **ESTRICTAMENTE PROHIBIDO invocar cualquier herramienta de edición, script o comando SSH**. Ese turno debe responderse ÚNICA Y EXCLUSIVAMENTE con texto en el chat. La invocación de herramientas queda diferida de forma obligatoria al turno posterior a recibir la aprobación explícita por escrito del usuario en el chat.

10. **Modo Solo Lectura por Defecto:**  
    En cualquier turno de diagnóstico, investigación o análisis, el agente solo puede invocar herramientas de lectura (`read_file`, `run_command` para lecturas locales). Queda ESTRICTAMENTE PROHIBIDO invocar herramientas de edición (`edit_file`, `write_file`) o comandos que muten archivos sin la orden explícita y por escrito del usuario en el chat.

11. **Aprobación Integral por Alcance de Componentes (Instancia Única):**  
    Antes de iniciar la ejecución técnica, el agente debe declarar con precisión y por adelantado la lista exacta de componentes, controladores, modelos, vistas y archivos que serán intervenidos. El usuario aprueba en una **ÚNICA INSTANCIA** todo el proceso. Una vez otorgada esta aprobación, el agente ejecuta el flujo completo de desarrollo y pruebas de punta a punta sin interrumpir al usuario para solicitar aprobación de cada diff individual.

12. **Delimitación Estricta de Componentes Autorizados:**  
    El agente tiene estrictamente prohibido modificar archivos, controladores o vistas ajenos a la lista de componentes autorizada en la instancia única. Cualquier necesidad colateral debe declararse explícitamente antes de tocarse.

13. **Auditoría Post-Ejecución y Trazabilidad `git diff`:**  
    Al finalizar la ejecución de los componentes autorizados, el agente debe presentar el resumen consolidado de cambios y la salida cruda de `git diff` para verificar empíricamente que la intervención se apegó estrictamente al alcance aprobado.

14. **Bloqueo Inmutable de Entornos:**  
    Durante el trabajo en DEV (`https://servidor.leanglobal.cl/lg-gsp-dev/` y `sch_leangsp`), queda estrictamente prohibido alterar variables de compilación hacia producción (`.env.production` o endpoints de prod).

---

## 📌 ARTÍCULO 3: Mandato Constitucional de Resolución de Fondo y Prohibición Absoluta de Parches de Síntoma ("Cero Parches")

1. **Principio Fundamental: Prohibición Total de Parches Cosméticos:**  
   Queda **ESTRICTAMENTE PROHIBIDO** aplicar soluciones que únicamente modifiquen la capa final de visualización, metan un `if` de excepción en el endpoint consumidor, o ejecuten un `UPDATE` manual aislado para salvar la fila que reportó el cliente.

2. **Resolución Estructural Obligatoria en 4 Niveles:**  
   Todo incidente, soporte o falla de datos debe ser diagnosticado y resuelto estructuralmente en los 4 niveles de la cadena de software:
   - **Nivel 1: Origen del Dato (Inception):** Corregir el componente de captura (PWA, CRM, importador) para que el dato nazca íntegro, validado y completo desde el primer milisegundo.
   - **Nivel 2: Servicios Intermedios y Motores de Cálculo (Core Logic):** Corregir controladores y lógica de negocio para que procesen la entidad de forma determinista y simétrica.  
     *PROHIBICIÓN TOTAL DE FALLBACKS TRAMPOSOS:* Queda estrictamente prohibido utilizar expresiones como `colacion || 60` o `piso || 8.0` que sobreescriban silenciosamente valores legítimos de `0` o modalidades especiales.
   - **Nivel 3: Modelo de Datos y Persistencia Relacional (Database Integrity):** Los datos críticos de negocio (IDs de operadores, riggers, equipos, tarifas) DEBEN vivir en columnas relacionales tipadas con claves foráneas, nunca ocultos exclusivamente en blobs JSON (`json_field`). Si una columna relacional existe (`id_user_rigger`), es inadmisible que quede en `NULL` si el proyecto tiene dicho recurso asignado.
   - **Nivel 4: Consolidación, Auditoría y Presentación Final (Output & Views):** La capa de presentación (Visor web, ITS, EDP, PDF) debe limitarse a reflejar con fidelidad matemática los datos consolidados, sin inventar ni reescribir lógica que debió resolverse aguas arriba.

3. **Obligación de Barrido Transversal y Auditoría SQL Histórica:**  
   Cuando un cliente o usuario reporte un incidente sobre una OT, un trabajador o un documento:
   - **PROHIBIDO EL SANEAMIENTO AISLADO:** El agente no puede limitarse a reparar únicamente el caso reportado.
   - **AUDITORÍA DE IMPACTO TRANSVERSAL:** El agente tiene la obligación inexcusable de ejecutar una consulta SQL de auditoría sobre toda la base de datos (`sch_leangsp_prod` y `sch_leangsp`) para identificar cuántas otras OTs, trabajadores o contratos presentan la misma inconsistencia.
   - **DATAFIX SISTÉMICO:** El saneamiento en base de datos debe abarcar a **TODOS** los registros afectados de forma determinista y documentada.

4. **Cero Tolerancia a Declaraciones Prematuras de Victoria:**  
   El agente tiene terminantemente prohibido responder que un caso está "resuelto", "solucionado" o "cerrado" si únicamente aplicó un parche cosmético en el frontend o en un único archivo. Toda solución de fondo exige verificar empíricamente los 4 niveles y los registros históricos.

---

## 📌 ARTÍCULO 4: Prohibición Absoluta de Archivos/Base64 en Base de Datos y Estándar de Almacenamiento LG-Storage

1. **Mandato Central de Prohibición Absoluta:**  
   **QUEDA TERMINANTEMENTE PROHIBIDO ALMACENAR FOTOGRAFÍAS, IMÁGENES, DOCUMENTOS, CADENAS BASE64 (`data:image/...`), BINARIOS O ARCHIVOS DE CUALQUIER NATURALEZA DENTRO DE COLUMNAS DE BASE DE DATOS.**  
   Esta prohibición aplica sin excepción a columnas `text`, `varchar`, `json`, `jsonb` y `bytea`.

2. **Estándar Arquitectónico Único (LG-Storage Standard):**
   - **Almacenamiento Físico en Disco:**  
     `/u05/LeanDocs/{tenant_code}/{app_env}/{modulo}/{YYYY}/{MM}/{filename_interno}`
   - **Catálogo Cerrado de Módulos:**  
     El parámetro `modulo` en `buildStoragePath(tenant, modulo)` solo acepta valores del catálogo oficial:  
     `['contratos', 'actas', 'cotizaciones', 'ot', 'reportes', 'certificados', 'general']`.  
     Queda estrictamente prohibido anidar IDs de proyecto o variables dentro de `modulo` (ej: `actas/109` es inválido).
   - **Registro de Metadatos (`tfmg_file`):**  
     Cada archivo subido genera un registro inmutable en `tfmg_file` que entrega un entero único: `id_doc`. En `path_relativo` SOLO se almacena la ruta relativa POSIX (ej: `GSP/dev/contratos/2026/10`). NUNCA almacenar rutas absolutas en base de datos.
   - **Persistencia Relacional Exclusiva por Referencia:**  
     En las tablas de negocio SOLO se permite persistir la clave foránea entera `id_doc` (ej: `id_doc_foto_inicio`, `id_doc_odometro_llegada`, `id_file_pdf`), o bien arrays JSON de metadatos ligeros `[ { "id_doc": 1673, "nombre": "foto.jpg", "url": "/api/archivo/ver/1673" } ]`. CERO cadenas Base64.
   - **Helper Canónico en Cliente:**  
     El frontend y PWA deben invocar la URL canónica `/api/archivo/ver/:id_doc` o el helper oficial `getStorageUrl(id_doc)`.

3. **Mandato de Arquitectura Offline en PWA / Terreno:**  
   La falta de conectividad en faena no justifica la persistencia de Base64 en la base de datos:
   - **IndexedDB:** Las evidencias fotográficas se persisten localmente en el dispositivo como `Blob` binario dentro de `IndexedDB` (`offline_pending_files`) indexadas por un UUID temporal local (`temp_uuid`).
   - **Pre-Flight Upload Pipeline:** Al recuperar conectividad (o antes del submit), el worker procesa los blobs pendientes contra `POST /v1/storage/upload`, reemplaza los `temp_uuid` por los `id_doc` definitivos y envía el payload relacional limpio a la API.
   - **Prohibición de Fallback:** Queda terminantemente prohibido asignar `obj.url = base64Compressed` como fallback para enviarlo a la base de datos.

4. **Doble Candado en Backend:**  
   Los endpoints deben rechazar con `HTTP 422 Unprocessable Entity` payloads que intenten inyectar Base64. Si un interceptor pre-persistencia detecta `data:image/`, debe desacoplarlo inmediatamente a `/u05/LeanDocs/`, registrarlo en `tfmg_file` y reemplazarlo por `id_doc` antes de ejecutar el query SQL.

---

## 📌 ARTÍCULO 5: Gobernanza de Base de Datos y Prohibición de Esquemas Hardcodeados

1. **Prohibición Absoluta de Esquemas Hardcodeados en SQL:**  
   Queda terminantemente prohibido escribir nombres de esquemas PostgreSQL (`sch_leangsp.`, `sch_leangsp_prod.`, `sch_transmac.`) en sentencias SQL dentro de controladores, modelos o servicios.

2. **Convención Canónica:**  
   Todas las consultas deben escribir exclusivamente el nombre de la tabla sin prefijo:
   - ✅ Correcto: `SELECT * FROM tpry_proyecto WHERE id_proyecto = $1`
   - ✅ Correcto: `INSERT INTO tope_acta_plataforma (...)`
   - ❌ Prohibido: `SELECT * FROM sch_leangsp.tpry_proyecto ...`  
   El pool de base de datos (`postgresPool.js`) ejecuta al conectar `SET search_path TO ${config.dbSchema}, public`. El esquema activo es resuelto automáticamente por el entorno (`APP_ENV`).

3. **Doble Indexación en Biblioteca Documental (`Documentos.vue`):**  
   Todo documento emitido debe tener trazabilidad visible inmediata en la Biblioteca:
   - **Dimensión 2 (Flota & Equipos):** Al consultar una máquina física (`id_equipo`), mostrar agregados: certificados de equipo (`tequ_documentacion`), actas 360° de terreno donde participó (entrega y retiro) y contratos de arriendo vigentes.
   - **Dimensión 4 (Clientes & Procesos OTs):** Toda OT debe listar reactivamente: cotizaciones PDF, contrato legal firmado FES (`id_doc`), actas de entrega/retorno, visitas técnicas e informes diarios de izaje.

---

## 📌 ARTÍCULO 6: Inmutabilidad de Etapas Concluidas y Mutación por Excepción

1. **Bloqueo Inmutable de Pestañas Concluidas (`Read-Only Mode`):**  
   Al confirmarse un hito operativo (ej. `Confirmar Asignación OT ➔ Preparación Salida`), las sub-tabs previas (**1. Validación**, **2. Asignación de Recursos**, **3. Acreditaciones Iniciales**) permanecen accesibles ÚNICAMENTE para consulta visual en modo solo lectura (`disabled` / `pointer-events-none`), desplegando el indicador visual `🔒 Etapa Concluida y Aprobada (Solo Lectura)`.

2. **Navegación Visual Monótona (Sin Regresión de Kanban):**  
   Navegar o hacer clic en pestañas previas para consultar datos NUNCA puede modificar el campo `subtab_activa` ni alterar la posición del proyecto en las columnas del Kanban. La variable `subtab_activa` registra el hito macro más alto alcanzado por la OT y es estrictamente monótona creciente (`newRank > currentRank`).

3. **Único Punto de Mutación: Sub-tab 5 (Preparación de Salida / Patio):**  
   Toda contingencia en faena o patio (falla de equipo, reemplazo de operador, o camión de apoyo extra) debe gestionarse exclusivamente en la Sub-tab 5 mediante el panel de **Excepciones de Flota**:
   - Reemplazo por falla: desasigna registrando motivo `DESASIGNADO_POR_FALLA` y asigna el nuevo recurso en `🔴 PENDIENTE_ACREDITACION_DELTA`.
   - Protocolo de Acreditación Delta: si cumple matriz del cliente ➔ `🟢 ACREDITADO`; si faltan documentos ➔ bloquea la Inspección de Patio (Template 76) únicamente para ese recurso.

4. **Gobernanza Financiera: Protocolo de Regularización de Jornadas (Control en Vivo ➔ ITS ➔ EDP):**  
   Ninguna jornada puede liquidarse en el Estado de Pago (EDP) ni enviarse a Facturación sin contar con uno de los **3 Linajes Probatorios Exclusivos**:
   - `🟢 FES Digital:` Reporte emitido desde PWA con firma canvas de mandante, geolocalización y código FES.
   - `📄 Doc Físico Regularizado:` Reporte administrativo generado por Analista de Gestión con respaldo obligatorio adjunto (PDF/foto de boleta física firmada por ITO o correo formal de aprobación).
   - `⚖️ Piso Mínimo Contractual:` Imputación formal de horas mínimas pactadas en cotización CRM (ej. 8 horas de standby) por causa imputable al mandante sin firma de terreno.  
   *Una vez emitido el ITS, las jornadas quedan selladas e inmutables.*

---

## 📌 ARTÍCULO 7: Gobernanza de Releases, Backlog y Candado Duro (Hard Gate de Despliegue)

1. **El Ciclo de Vida Inviolable de 6 Pasos:**
   - **Paso 1: Trazabilidad en Backlog Físico (`Gestión/tareas.md`):** Todo cambio debe estar respaldado por un código formal `REQ-XXX` con su alcance detallado y marcado como completado (`[x]`).
   - **Paso 2: Incremento Semántico en `package.json`:** Elevar el número de versión (`1.0.XX ➔ 1.0.XY`) en `package.json` de Frontend o PWA antes de compilar.
   - **Paso 3: Documentación en `RELEASE_LOG.md`:** Declarar el bloque `## [Producto] - Versión X.X.X` vinculando explícitamente `Requerimiento Backlog: REQ-XXX`, fecha, ambiente y desglose técnico por capas.
   - **Paso 4: Compilación Determinista:** Ejecutar `npm run build` o `vite build` asegurando `exit code 0` y cero warnings bloqueantes.
   - **Paso 5: Git Checkpoint:** Asegurar los cambios en el control de versiones con convención `chore(release): vX.X.X ...`.
   - **Paso 6: Despliegue con Hard Gate:** El script de despliegue valida automáticamente los pasos 1, 2 y 3. Si todo cumple, transfiere archivos y sincroniza la base de datos PostgreSQL de forma indivisible.

2. **Candado Duro Pre-Deploy en Scripts de Despliegue:**  
   Los scripts de despliegue (`deploy_web_now.js`, `deploy_pwa_now.js`) tienen prohibido conectarse por SSH si no superan la validación local determinista de `package.json`, `RELEASE_LOG.md` y `Gestión/tareas.md`.

3. **Sincronización Automática en Base de Datos (`tcfg_backlog` y `tcfg_releases`):**  
   Todo despliegue debe actualizar de forma indivisible en PostgreSQL:
   - `sch_leangsp.tcfg_backlog`: marcar `estado = 'Implementado'` y `fecha_implementacion = CURRENT_DATE` para el `codigo_req`.
   - `sch_leangsp.tcfg_releases`: insertar o actualizar `version`, `fecha_release`, `titulo`, `requerimientos_asociados`.

---

## 📌 ARTÍCULO 8: Auditoría Cero Confianza y Certificación QA End-to-End de Ciclo Completo de Negocio

1. **Protocolo Cero Confianza y Prohibición de QA Mental:**  
   Un subagente QA NUNCA aprueba código basándose únicamente en leer lo que el desarrollador afirma haber modificado, ni mediante mocks ciegos de prueba unitaria. Toda afirmación de éxito debe estar respaldada por una ejecución real con evidencia reproducible (código HTTP, base de datos, build 0 errores).

2. **Separación Estricta de Roles:**  
   La certificación QA debe ser ejecutada por un subagente especialista independiente (`qa-business-specialist`), nunca por el mismo agente que implementó el código.

3. **Ciclo Completo de Negocio:**  
   Las pruebas abarcan la cadena integral de valor: desde la entrada comercial (CRM / Cotización / OT), pasando por la operación en terreno (PWA / Report Diario / ITS), hasta el impacto financiero final (EDP / Facturación DTE Laudus) y de RRHH (Incentivos de Operadores / Cierre Mensual Omar).

4. **Triple Evidencia Física Obligatoria:**  
   Toda certificación QA en DEV o PROD debe generar triple evidencia auditable guardada físicamente en la carpeta `QA/REQ-XXXX_<Descripcion>_<DEV|PROD>/`:
   - **Evidencia 1 (Capturas UI Reales):** Capturas de pantalla reales de navegador (Chrome DevTools / Puppeteer) en desktop y viewport móvil (375x667).
   - **Evidencia 2 (Caja Blanca en BD PostgreSQL):** Registros crudos obtenidos de consultas SQL reales con claves foráneas, estados y timestamps.
   - **Evidencia 3 (Cuadratura Matemática):** Verificación matemática al centavo del 100% de los cálculos (tarifas, horas extras, standbys, viáticos, subtotales, IVA y total).

5. **Persistencia Obligatoria de Casos Testigo Vivos en DEV (Cero Teardown):**  
   Queda estrictamente prohibido limpiar, eliminar o hacer rollback destructivo de los proyectos, OTs, reports y EDPs creados durante la certificación en DEV. Los datos creados deben quedar vivos y persistidos en `sch_leangsp` con sus IDs documentados para auditoría posterior.

---

## 📌 ARTÍCULO 9: Protocolo de Checkpoints Periódicos en Git

1. **Commit Preventivo Inicial:**  
   Antes de iniciar cualquier edición de código, el agente debe verificar el estado del repositorio (`git status`). Si existen cambios previos pendientes y compilados limpiamente, debe realizar un commit local de resguardo antes de modificar nuevos archivos.

2. **Commit Obligatorio por Hito Exitoso (`npm run build` 0 Errores):**  
   Tan pronto como un componente, vista o corrección pase la verificación de compilación local (`npm run build` / `vite build`) con **0 errores**, el agente DEBE ejecutar automáticamente un `git commit` descriptivo reconociendo el hito alcanzado.

3. **Prohibición Absoluta de Acumulación de Tareas:**  
   Queda estrictamente prohibido avanzar a una segunda tarea, ajuste o refactorización sin haber registrado el commit del hito anterior.

4. **Convención Semántica:**  
   Los commits deben seguir la convención: `feat(...)`, `fix(...)`, `refactor(...)`, `chore(...)`.

---

## 📌 ARTÍCULO 10: Infraestructura, Servicios y Terminología Canónica de Dominio

1. **Infraestructura y Conexión SSH:**
   - **Servidor Remoto:** Linux CentOS (`servidor.leanglobal.cl` / 138.255.103.18), Puerto SSH `1295`.
   - **Acceso `nodeadmin` (Obligatorio):** `nodeadmin` no posee acceso SSH directo. Para operar como `nodeadmin` en el servidor remoto (PM2, `git pull`, inspección de logs/BD), se debe conectar por SSH con `root` y ejecutar inmediatamente `su - nodeadmin -c "..."`.
   - **Gestor de Procesos:** PM2 con el nombre `lean-services-gsp` (DEV: PM2 ID `10`, puerto `3010`; PROD: PM2 ID `13`, puerto `3016`).
   - **Restricción Estricta de Ámbito:** Queda estrictamente prohibido modificar, detener o reiniciar cualquier otro backend o proceso distinto a `lean-services-gsp` (DEV ID `10` / PROD ID `13`). Nunca matar procesos globales de Node.js en el servidor remoto.
   - **Proxy Nginx:** `/etc/nginx/sites-enabled/https_le.conf` (mapea `/lg-gsp/` al puerto correspondiente).

2. **Servicio de Mensajería y Correo Enriquecido B2B (`POST /message`):**
   - En el backend de LeanGlobal (`messageModel.js`), el servidor asigna el parámetro `cuerpo` directamente al campo `html` de Nodemailer (`html: req.body.cuerpo`).
   - Todo cliente frontend o llamador de API DEBE enviar el string completo del marcado HTML enriquecido en el campo `cuerpo` (`{ para, asunto, cuerpo: htmlContent }`). Queda prohibido enviar texto plano o enviar la maqueta en `html:`.

3. **Terminología Canónica del Dominio y Recursos:**
   - **Terminología Oficial de Rigger:** SIEMPRE se habla de **`Rigger`** (nunca de `Señalero` ni `Rigger / Señalero`).
   - **Separación Semántica Estricta de Recursos:**
     - *Tabla 1 (Flota & Equipos):* Reservada ÚNICA Y EXCLUSIVAMENTE para maquinaria física, grúas telescópicas, camiones pluma y equipos de izaje/transporte.
     - *Tabla 2 (Tripulación & Personal Asignado):* Matriz donde se gestionan y asignan los recursos humanos (Operador de Grúa, Rigger, Chofer, Supervisor).
   - **Umbrales Semafóricos de Acreditación (Regla 30 Días):**
     - `🟢 VIG (Vigente):` El documento tiene más de 30 días de vigencia antes de su expiración.
     - `🟡 VNC (Por Vencer):` El documento expira en 30 días o menos (alerta preventiva).
   - **Operación Exclusiva de Grúas Móviles Telescópicas:** Grúas San Pablo opera exclusivamente grúas móviles telescópicas (AT/RT) y camiones pluma para izaje industrial, minería y logística pesada.

4. **PROHIBICIÓN ESTRICTA DE EMOJI DE GRÚA DE CONSTRUCCIÓN:**  
   Está terminantemente prohibido utilizar el emoji de grúa de construcción (código Unicode U+1F3D7) en cualquier respuesta de chat, título, tabla, diagrama Mermaid, código, archivo o documento generado. Queda igualmente prohibida cualquier alusión a grúas torre o edificación en altura.

---

## 📌 ARTÍCULO 11: Documentación Obligatoria de Casos de Soporte (`Soporte/`)

1. **Documentación Automática sin Preguntar:**  
   **TODOS** los incidentes y casos de soporte de producción deben ser documentados de forma obligatoria y automática al resolverse o declararse cerrados, sin preguntar al usuario si desea documentarlos.

2. **Estructura Requerida:**  
   Cada caso exige crear su ficha canónica de 7 secciones en `Soporte/CASO-YYYYMMDD-XX_<Descripcion>.md` y registrar la fila correspondiente en la tabla maestra de [Soporte/README.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/Soporte/README.md).

---

## 📌 ARTÍCULO 12: Protocolo de Traspaso a QA y Exportación a Google Drive

- **Workflow Canónico:** Consúltese [workflows/qa_export_and_delivery.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/.agents/workflows/qa_export_and_delivery.md).
- **Destino Físico Google Drive:** `G:\Mi unidad\Gruas San Pablo - LeanGlobal\` (ID Raíz: `1yHYhyIH6_FpQGxJdFBuvI54GEoRr1c3H`).
- **Estructura Requerida:** `Spec/` (Especificaciones canónicas), `Proyecto/` (Fuentes limpios) y `_historico/` (Backups automáticos versionados).

---

## 📌 ARTÍCULO 13: Memoria Liviana de Soporte en Producción (`Soporte/BITACORA_PROD.md`)

1. **Lectura Obligatoria al Inicio de Todo Caso PROD:**  
   Antes de explorar el repositorio o consultar el servidor ante un incidente de Producción, el agente DEBE leer [Soporte/BITACORA_PROD.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión Operación Grúas/Soporte/BITACORA_PROD.md) para aprovechar el historial de causas raíz, IDs de entorno y soluciones ya aplicadas con mínimo consumo de tokens.
2. **Actualización Obligatoria al Cerrar Cada Incidente:**  
   Al concluir y verificar cualquier caso de soporte en Producción, el agente DEBE agregar una fila compacta (1 línea) en la tabla de [Soporte/BITACORA_PROD.md](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión Operación Grúas/Soporte/BITACORA_PROD.md) con fecha, OT/ID, síntoma, causa raíz, archivo/BD intervenida y estado.

---

## 📌 ARTÍCULO 14: Protocolo Seguro de `git commit` en Windows (`core.fsmonitor=false`)

1. **Prohibido ejecutar `git commit` interactivo directo desde shells automatizadas en este workspace:**  
   Este repositorio tiene `core.fsmonitor=true` en `.git/config`, lo que retiene handles/pipes en Windows y deja colgada la sesión indefinidamente al invocar `git commit` (la ruta `Google Drive` es únicamente el nombre de la carpeta local, no la causa del bloqueo).
2. **Procedimiento Obligatorio (< 10 segundos) — Script `.cjs` en `scratch/` (Prohibido `node -e` inline o pipes en PowerShell):**  
   - **PROHIBIDO** usar `node -e "..."` multilínea o pipes PowerShell para `git commit` / `commit-tree` (PowerShell retiene handles de consola y deja el comando colgado).  
   - Escribir un archivo `.cjs` en `<Artifact Directory Path>/scratch/fast_commit.cjs` y ejecutar `node "...\fast_commit.cjs"` usando `spawnSync('git', ['-c', 'core.fsmonitor=false', '-c', 'core.untrackedcache=false', ...args], { windowsHide: true, timeout: 15000, encoding: 'utf8', input })`:
     1. `git add -- <archivos_exactos>`
     2. `git write-tree`
     3. `git rev-parse HEAD`
     4. `git commit-tree <tree> -p <parent>` pasando el mensaje por `opts.input`
     5. `git update-ref refs/heads/<rama> <commit>`
     6. `git push origin <rama>`

