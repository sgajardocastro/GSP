# Caso de Soporte: Pantalla Negra al Entrar a Paso 5 (Control de Flota & Despacho) por ReferenceError en esCasoSoloPlataformas

---

## 1. Ficha del Incidente
- **ID del Caso:** `CASO-20261125-01`
- **Fecha / Hora:** 2026-11-25 18:04 CLT
- **Operador / Usuario Afectado:** Alfonso Porperallo / Control de Gestión / Administración GSP
- **Negocio / OT:** `GSP-2611-00070` (`id_proyecto = 136`), INVERSIONES E INMOBILIARIA PLAENGE CHILE LTDA
- **Equipo Involucrado:** Flota combinada: Grúa Telescópica 100 Ton (`id_equipo = 47`), Traslado Contrapesos (`id_equipo = 82`) y Cama Baja sin chofer asignado (`id_equipo = 73`)
- **Ambiente:** Desarrollo (`DEV`) — `https://servidor.leanglobal.cl/lg-gsp-dev/`
- **Severidad:** Alta (bloqueo total de visualización de la Subpestaña 5: Control de Flota & Despacho)

---

## 2. Síntoma Reportado por Terreno
- **Descripción del Usuario:**  
  *"hice esa OT de prueba, y le pasa lo mismo que a la del sabado, al pasar al paso 5 de control flota se va a negro la pagina. Diagnóstico y solución?"*
- **Componente Afectado:**  
  Vista CRM de Oportunidad y Preparación Operacional (`GestorOportunidades.vue`), subtab `preparacion_salida` ("5. Control de Flota & Despacho"). Al pulsar el botón del paso 5 desde cualquier pestaña previa, la pantalla se va completamente a negro (pantalla en blanco / crash fatal de render en Vue 3).

---

## 3. Diagnóstico Técnico & Evidencia Empírica
1. **Inspección de Base de Datos en DEV (`sch_leangsp`):**
   - El proyecto 136 posee 3 equipos asignados en `tpry_rel_equipo`:
     - ID 47: Grúa 100 Ton (`PRINCIPAL`)
     - ID 82: Traslado de Contrapesos (`TRASLADO_AUXILIAR`)
     - ID 73: Cama Baja (`TRASLADO_AUXILIAR`)
   - En `tpry_rel_persona`, la Grúa 47 tiene Operador (User 103) y Rigger (User 25); el Traslado 82 tiene Chofer (User 8).  
     Sin embargo, **la Cama Baja 73 no tiene chofer asignado** (`chofer_id: null`).
2. **Inspección de Código y Runtime Frontend:**
   - Al renderizar el paso 5, se itera sobre `equiposAsignadosLista` (`[47, 82, 73]`).
   - Para la Cama Baja 73, la función resolutora `getOperadorAsignadoAEquipo(73)` recorre secuencialmente:
     - Paso 1 (Flota Principal): No match.
     - Paso 2 (Equipos Extra): Match, pero `chofer_id` es `null`.
     - Paso 3 (Tripulación): No match.
     - Paso 4 (Inspección Patio): No match.
     - Paso 5 (Fallback línea 15333):  
       `if (!targetUserId && lPrincipal.length === 1 && !esCasoSoloPlataformas.value && operacionesAssignment.value?.operador_id)`
   - La variable `esCasoSoloPlataformas` **no existe en todo el componente** (nunca fue declarada ni importada).
   - JavaScript lanza de inmediato en runtime:
     `ReferenceError: esCasoSoloPlataformas is not defined`
   - Al producirse dentro del ciclo de renderizado de la plantilla Vue 3 (evaluado por `getInspeccionEquipo`, `getNombreOperadorAsignado` y el semáforo `statusSegmento2`), Vue desmonta el árbol de componentes y la pantalla colapsa a negro.

---

## 4. Causa Raíz de Arquitectura
1. **Identificador No Declarado en Scope:** En una iteración previa de soporte, se introdujo una cláusula de guarda `!esCasoSoloPlataformas.value` asumiendo que existía como ref reactivo, cuando el helper canónico del componente es la función `esLineaPlataforma(l)`.
2. **Contaminación de Fallback entre Grúa Principal y Flota Auxiliar:** El paso 5 de `getOperadorAsignadoAEquipo` no verificaba si el `eqId` evaluado era efectivamente el equipo principal de la OT, intentando heredar el operador de la grúa a cualquier vehículo de transporte secundario sin conductor.

---

## 5. Plan de Mitigación y Resolución (Cero Parches)
1. **Especificación Canónica:** Incorporación de la regla `INV-DESPACHO-09` en la Spec Maestra `.agents/specs/29_analisis_preparacion_salida_y_despacho_convoy_spec.md`.
2. **Corrección de Fondo en Frontend (`GestorOportunidades.vue:15330`):**
   - Eliminación del identificador inexistente `esCasoSoloPlataformas.value`.
   - Sustitución por `!esLineaPlataforma(lPrincipal[0])`.
   - Inyección de verificación estricta de identidad: el fallback de operador solo se aplica si el `eqId` coincide unívocamente con el equipo principal. Si es un equipo auxiliar sin chofer, retorna `null` limpiamente mostrando *"Sin Operador Asignado"* sin colapsar el render.
3. **Compilación y Despliegue:** `npm run build:dev` ejecutado sin errores (55.34s) y sincronización de bundles a `/var/www/html/lg-gsp-dev/` y `/usr/share/nginx/html/lg-gsp-dev/`.
4. **Verificación Empírica Automatizada:** Ejecución con Puppeteer headless y Chrome sobre `https://servidor.leanglobal.cl/lg-gsp-dev/crm?id_proyecto=136&subtab=preparacion_salida`, certificando carga del DOM completa (`htmlLength: 69806`), presencia de títulos y tarjetas operativas y **cero ReferenceErrors** en consola.

---

## 6. Protocolo de Respuesta y Guía al Usuario / Operador
- La vista del Paso 5 (Control de Flota & Despacho) ya se encuentra 100% operativa en DEV.
- Si una OT incluye vehículos auxiliares de transporte (Camas Bajas, Camiones de Apoyo) sin conductor asignado, la pantalla se renderizará de forma normal mostrando la tarjeta con la advertencia *"Sin Operador Asignado"* y el botón *"⚠️ Sin Fono (Ingresar)"*, permitiendo ingresar los datos o despachar el viaje sin bloqueos ni pantallas negras.

---

## 7. Lecciones Aprendidas y Acciones Preventivas
1. **Prohibición Estricta de Variables Globales No Declaradas:** Cualquier lógica condicional basada en tipos de servicio o categorías de equipo debe consumir exclusivamente los helpers canónicos auditados (`esLineaPlataforma`, `isPersonalLine`, `isTrasladoLine`).
2. **Defensa en Profundidad en Funciones Resolutoras:** Las funciones auxiliares consumidas en plantillas de Vue (`v-for`, `:title`, `:disabled`) deben programarse como funciones puras libres de efectos secundarios y con retornos seguros ante datos incompletos.
