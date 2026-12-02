# Blueprint Quirúrgico Literal: Paridad `RENTAL` en PROD y Resolución Estructural Casos `009`, `007` y `006`

> [!IMPORTANT]
> **Instrucciones Estrictas para el Agente Ejecutor (Apto para `Hydrogen Low` / `Hydrogen Medium`):**
> * Todos los bloques `Target` y `Replacement` de este documento fueron extraídos **carácter por carácter** de los archivos reales verificados hoy. Aplícalos con `edit_file` sin inventar ni alterar una sola línea.
> * **PROHIBIDO** modificar en base de datos el proyecto testigo `id_proyecto = 184` (`RYL-2612-00009`).
> * **PROHIBIDO** ejecutar `pm2` como `root`; usar exclusivamente `su - nodeadmin -c "pm2 restart 10"` (DEV) y `su - nodeadmin -c "pm2 restart 13"` (PROD).
> * **PROHIBIDO** usar nombres de esquema hardcodeados (`sch_leangsp.` / `sch_leangsp_prod.`) dentro de archivos `.js` de la aplicación.
> * **PROHIBIDO** usar el emoji de grúa de construcción en cualquier respuesta o archivo.

---

## Contexto Empírico Verificado (Por qué ocurrieron los 3 casos)

1. **Desfase MD5 detectado en PROD (`/home/nodeadmin/proyectos/lean-services-gsp-prod/src/`):**
   * `utils/lineaCobroUnico.js`, `models/proyectoModel.js` y `services/motorValorizacionService.js` **no estaban sincronizados en PROD** respecto a DEV/Local.
   * En **Caso `009` (`RYL-2612-00009`, `id_proyecto = 184`)**, el antiguo `lineaCobroUnico.js` en PROD trató `"Valor Fijo Diario"` como cobro único al guardar (dejando `cantidad_dias: null, cantidad: 1, subtotal: 80000`), y el antiguo `proyectoModel.js` en PROD imprimió `1 Servicio | $80.000`. Además, en JS `Number(null)` es `0`, por lo que `!== undefined` fallaba cuando `cantidad_dias` era `null`.
2. **Caso `007` Metco (`GSP-2611-00007`, `id_proyecto = 36`):**
   * La línea es `"unidad": "Horas Mes Minimas"`, `"pisoMinimo": 180`, `"valorUnitario": 58000`.
   * `itsController.js` y `itsPdfService.js` evaluaban `unid.includes('MES')` sin separar `Horas Mes Minimas` de `Valor Fijo Mensual`, imprimiendo `MODALIDAD MENSUAL (BASE 30D)` (omitiendo las `180` horas) y `$58.000 / MES` en vez de `$58.000 / HR`.
3. **Caso `006` Royal (`RYL-2611-00006`, `id_proyecto = 130`):**
   * En `tpry_rel_equipo` (`id_rel_equipo = 92`), el camión `RWJL.23-K` (`rol_equipo = 'Cama Baja #1'`, `id_equipo = 79`) quedó con `seccion_asignacion = 'PRINCIPAL'` y `genera_report_diario = true`, provocando que el auto-rollover insertara el report fantasma `id_reporte_avance = 245` (`CERRADO_POR_DEFECTO`, `2026-11-23`).
   * En `edpPdfService.js`, la banda KPI contaba filas (`reportsComerciales.length = 2` ➔ `2 DÍAS` en vez de `1 DÍA` único `2026-11-23`) y mostraba `0.0 HRS BASE + 0.0 HRS EXTRA` en un servicio `Valor Fijo`.

---

## Paso 1: Editar `ejecucion/backend_remoto/src/models/proyectoModel.js`

Archivo: [proyectoModel.js](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/ejecucion/backend_remoto/src/models/proyectoModel.js) (líneas `1116-1138`).

* **Target exacto:**
```javascript
        if (unidad === 'Horas Diarias Minimas') {
          const dias = Number(line.cantidad_dias !== undefined ? line.cantidad_dias : line.cantidad) || 1;
          const horas = Number(line.cantidad_horas !== undefined ? line.cantidad_horas : line.pisoMinimo) || 8;
          cantBaseTexto = `${dias} ${dias === 1 ? 'Día' : 'Días'} × ${horas} hrs/día`;
          tarifaTexto = `${formatCLP(price)} / hr`;
          totalLine = dias * horas * price;
        } else if (unidad === 'Horas Mes Minimas' || unidad === 'Horas Mensuales Minimas') {
          const meses = Number(line.cantidad_meses !== undefined ? line.cantidad_meses : line.cantidad) || 1;
          const horas = Number(line.cantidad_horas !== undefined ? line.cantidad_horas : line.pisoMinimo) || 180;
          cantBaseTexto = `${meses} ${meses === 1 ? 'Mes' : 'Meses'} × ${horas} hrs/mes`;
          tarifaTexto = `${formatCLP(price)} / hr`;
          totalLine = meses * horas * price;
        } else if (unidad === 'Valor Fijo Diario') {
          const dias = Number(line.cantidad_dias !== undefined ? line.cantidad_dias : line.cantidad) || 1;
          cantBaseTexto = `${dias} ${dias === 1 ? 'Día' : 'Días'} corridos`;
          tarifaTexto = `${formatCLP(price)} / día`;
          totalLine = dias * price;
        } else if (unidad === 'Valor Fijo Mensual') {
          const meses = Number(line.cantidad_meses !== undefined ? line.cantidad_meses : line.cantidad) || 1;
          cantBaseTexto = `${meses} ${meses === 1 ? 'Mes' : 'Meses'} (Base 30 días)`;
          tarifaTexto = `${formatCLP(price)} / mes`;
          totalLine = meses * price;
```

* **Replacement exacto:**
```javascript
        if (unidad === 'Horas Diarias Minimas') {
          const dias = Number((line.cantidad_dias !== undefined && line.cantidad_dias !== null) ? line.cantidad_dias : line.cantidad) || 1;
          const horas = Number((line.cantidad_horas !== undefined && line.cantidad_horas !== null) ? line.cantidad_horas : line.pisoMinimo) || 8;
          cantBaseTexto = `${dias} ${dias === 1 ? 'Día' : 'Días'} × ${horas} hrs/día`;
          tarifaTexto = `${formatCLP(price)} / hr`;
          totalLine = dias * horas * price;
        } else if (unidad === 'Horas Mes Minimas' || unidad === 'Horas Mensuales Minimas') {
          const meses = Number((line.cantidad_meses !== undefined && line.cantidad_meses !== null) ? line.cantidad_meses : line.cantidad) || 1;
          const horas = Number((line.cantidad_horas !== undefined && line.cantidad_horas !== null) ? line.cantidad_horas : line.pisoMinimo) || 180;
          cantBaseTexto = `${meses} ${meses === 1 ? 'Mes' : 'Meses'} × ${horas} hrs/mes`;
          tarifaTexto = `${formatCLP(price)} / hr`;
          totalLine = meses * horas * price;
        } else if (unidad === 'Valor Fijo Diario') {
          let dias = Number((line.cantidad_dias !== undefined && line.cantidad_dias !== null) ? line.cantidad_dias : line.cantidad) || 0;
          if (dias <= 0 && line.fecha_plan_ini && line.fecha_plan_fin) {
            const dIni = new Date(`${String(line.fecha_plan_ini).slice(0, 10)}T00:00:00Z`);
            const dFin = new Date(`${String(line.fecha_plan_fin).slice(0, 10)}T00:00:00Z`);
            if (!isNaN(dIni.getTime()) && !isNaN(dFin.getTime()) && dFin >= dIni) {
              dias = Math.floor((dFin - dIni) / 86400000) + 1;
            }
          }
          if (dias <= 0) dias = 1;
          cantBaseTexto = `${dias} ${dias === 1 ? 'Día' : 'Días'} corridos`;
          tarifaTexto = `${formatCLP(price)} / día`;
          totalLine = dias * price;
        } else if (unidad === 'Valor Fijo Mensual') {
          const meses = Number((line.cantidad_meses !== undefined && line.cantidad_meses !== null) ? line.cantidad_meses : line.cantidad) || 1;
          cantBaseTexto = `${meses} ${meses === 1 ? 'Mes' : 'Meses'} (Base 30 días)`;
          tarifaTexto = `${formatCLP(price)} / mes`;
          totalLine = meses * price;
```

---

## Paso 2: Editar `ejecucion/backend_remoto/src/services/motorValorizacionService.js`

Archivo: [motorValorizacionService.js](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/ejecucion/backend_remoto/src/services/motorValorizacionService.js) (líneas `299-330`).

* **Target exacto:**
```javascript
  if (unidad === 'Horas Diarias Minimas') {
    const dias = Math.max(1, Number(nodo.cantidad_dias !== undefined ? nodo.cantidad_dias : (nodo.cantidad || 1)) || 1);
    const horasMinimas = Math.max(1, Number(nodo.cantidad_horas !== undefined ? nodo.cantidad_horas : (nodo.piso_minimo_horas !== undefined ? nodo.piso_minimo_horas : (nodo.pisoMinimo || 8))) || 8);
    return Math.round(dias * horasMinimas * valorUnitario);
  }

  if (unidad === 'Horas Mes Minimas') {
    const meses = Math.max(1, Number(nodo.cantidad_meses !== undefined ? nodo.cantidad_meses : (nodo.cantidad || 1)) || 1);
    const bolsaHoras = Math.max(1, Number(nodo.cantidad_horas !== undefined ? nodo.cantidad_horas : (nodo.piso_minimo_horas !== undefined ? nodo.piso_minimo_horas : (nodo.pisoMinimo || 180))) || 180);
    return Math.round(meses * bolsaHoras * valorUnitario);
  }

  if (unidad === 'Hora Efectiva') {
    const horas = Math.max(0, Number(nodo.cantidad_horas !== undefined ? nodo.cantidad_horas : (nodo.cantidad || 1)) || 1);
    return Math.round(horas * valorUnitario);
  }

  if (unidad === 'Valor Fijo Diario') {
    const dias = Math.max(1, Number(nodo.cantidad_dias !== undefined ? nodo.cantidad_dias : (nodo.cantidad || 1)) || 1);
    return Math.round(dias * valorUnitario);
  }

  if (unidad === 'Valor Fijo Semanal') {
    const semanas = Math.max(1, Number(nodo.cantidad_semanas !== undefined ? nodo.cantidad_semanas : (nodo.cantidad || 1)) || 1);
    return Math.round(semanas * valorUnitario);
  }

  if (unidad === 'Valor Fijo Mensual') {
    const meses = Math.max(1, Number(nodo.cantidad_meses !== undefined ? nodo.cantidad_meses : (nodo.cantidad || 1)) || 1);
    return Math.round(meses * valorUnitario);
  }
```

* **Replacement exacto:**
```javascript
  if (unidad === 'Horas Diarias Minimas') {
    const dias = Math.max(1, Number((nodo.cantidad_dias !== undefined && nodo.cantidad_dias !== null) ? nodo.cantidad_dias : (nodo.cantidad || 1)) || 1);
    const horasMinimas = Math.max(1, Number((nodo.cantidad_horas !== undefined && nodo.cantidad_horas !== null) ? nodo.cantidad_horas : ((nodo.piso_minimo_horas !== undefined && nodo.piso_minimo_horas !== null) ? nodo.piso_minimo_horas : (nodo.pisoMinimo || 8))) || 8);
    return Math.round(dias * horasMinimas * valorUnitario);
  }

  if (unidad === 'Horas Mes Minimas') {
    const meses = Math.max(1, Number((nodo.cantidad_meses !== undefined && nodo.cantidad_meses !== null) ? nodo.cantidad_meses : (nodo.cantidad || 1)) || 1);
    const bolsaHoras = Math.max(1, Number((nodo.cantidad_horas !== undefined && nodo.cantidad_horas !== null) ? nodo.cantidad_horas : ((nodo.piso_minimo_horas !== undefined && nodo.piso_minimo_horas !== null) ? nodo.piso_minimo_horas : (nodo.pisoMinimo || 180))) || 180);
    return Math.round(meses * bolsaHoras * valorUnitario);
  }

  if (unidad === 'Hora Efectiva') {
    const horas = Math.max(0, Number((nodo.cantidad_horas !== undefined && nodo.cantidad_horas !== null) ? nodo.cantidad_horas : (nodo.cantidad || 1)) || 1);
    return Math.round(horas * valorUnitario);
  }

  if (unidad === 'Valor Fijo Diario') {
    const dias = Math.max(1, Number((nodo.cantidad_dias !== undefined && nodo.cantidad_dias !== null) ? nodo.cantidad_dias : (nodo.cantidad || 1)) || 1);
    return Math.round(dias * valorUnitario);
  }

  if (unidad === 'Valor Fijo Semanal') {
    const semanas = Math.max(1, Number((nodo.cantidad_semanas !== undefined && nodo.cantidad_semanas !== null) ? nodo.cantidad_semanas : (nodo.cantidad || 1)) || 1);
    return Math.round(semanas * valorUnitario);
  }

  if (unidad === 'Valor Fijo Mensual') {
    const meses = Math.max(1, Number((nodo.cantidad_meses !== undefined && nodo.cantidad_meses !== null) ? nodo.cantidad_meses : (nodo.cantidad || 1)) || 1);
    return Math.round(meses * valorUnitario);
  }
```

---

## Paso 3: Editar `itsController.js` e `itsPdfService.js` (Caso Metco `007` — `180 HORAS MENSUALES` y `$58.000 / HR`)

### 3.1. `ejecucion/backend_remoto/src/controllers/itsController.js` (líneas `2533-2548`)
Archivo: [itsController.js](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/ejecucion/backend_remoto/src/controllers/itsController.js)

* **Target exacto:**
```javascript
        const unidEqUpper = String(lineaComercialEq?.unidad || lineaComercialEq?.unidad_cobro || '').toUpperCase();
        const esMensualEq = unidEqUpper.includes('MES') || tipoContexto === 'MENSUAL';
        const esDiarioEq = !esMensualEq && !unidEqUpper.includes('HORA') && !unidEqUpper.includes('MINIMA') && (unidEqUpper.includes('DIARI') || unidEqUpper === 'DIA' || unidEqUpper === 'DÍA');
        const esFijoEq = Boolean(its?.es_valor_fijo) || (!esMensualEq && !esDiarioEq && unidEqUpper.includes('FIJO'));
        const hrsMinEq = Number(
          lineaComercialEq?.pisoMinimo ??
          lineaComercialEq?.piso_minimo ??
          lineaComercialEq?.horas_minimas ??
          lineaComercialEq?.cantidad_horas ??
          (its?.horas_minimas_pactadas > 0 ? its.horas_minimas_pactadas : horasMinimas) ??
          8
        );
        const horasMinimasStr = esOperativoReal
          ? (esFijoEq ? 'NO APLICA (VALOR FIJO)' : (esMensualEq ? 'MODALIDAD MENSUAL' : `${hrsMinEq} HORAS DIARIAS`))
          : 'NO APLICA';
```

* **Replacement exacto:**
```javascript
        const unidEqUpper = String(lineaComercialEq?.unidad || lineaComercialEq?.unidad_cobro || '').toUpperCase();
        const esHorasMesEq = unidEqUpper.includes('MES') && (unidEqUpper.includes('HORA') || unidEqUpper.includes('MINIMA') || unidEqUpper.includes('MÍNIMA') || unidEqUpper.includes('BOLSA'));
        const esValorFijoMensualEq = !esHorasMesEq && (unidEqUpper.includes('MES') || (tipoContexto === 'MENSUAL' && !lineaComercialEq));
        const esMensualEq = esHorasMesEq || esValorFijoMensualEq || tipoContexto === 'MENSUAL';
        const esDiarioEq = !esMensualEq && !unidEqUpper.includes('HORA') && !unidEqUpper.includes('MINIMA') && (unidEqUpper.includes('DIARI') || unidEqUpper === 'DIA' || unidEqUpper === 'DÍA');
        const esFijoEq = Boolean(its?.es_valor_fijo) || (!esMensualEq && !esDiarioEq && unidEqUpper.includes('FIJO'));
        const hrsMinEq = Number(
          lineaComercialEq?.pisoMinimo ??
          lineaComercialEq?.piso_minimo ??
          lineaComercialEq?.horas_minimas ??
          lineaComercialEq?.cantidad_horas ??
          (its?.horas_minimas_pactadas > 0 ? its.horas_minimas_pactadas : horasMinimas) ??
          (esHorasMesEq ? 180 : 8)
        );
        const horasMinimasStr = esOperativoReal
          ? (esFijoEq
              ? 'NO APLICA (VALOR FIJO)'
              : (esHorasMesEq
                  ? `${hrsMinEq || 180} HORAS MENSUALES`
                  : (esValorFijoMensualEq
                      ? 'MODALIDAD MENSUAL (BASE 30D)'
                      : (esDiarioEq ? 'MODALIDAD RENTAL DIARIO' : `${hrsMinEq} HORAS DIARIAS`))))
          : 'NO APLICA';
```

### 3.2. `ejecucion/backend_remoto/src/services/itsPdfService.js` (líneas `259-282`)
Archivo: [itsPdfService.js](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/ejecucion/backend_remoto/src/services/itsPdfService.js)

* **Target exacto:**
```javascript
  const formatearHrsMinEquipo = (eqObj, lMatch) => {
    if (eqObj?.horas_minimas) return eqObj.horas_minimas;
    if (esValorFijo) return 'NO APLICA (VALOR FIJO)';
    const unid = String(lMatch?.unidad || lMatch?.unidad_cobro || '').toUpperCase();
    if (unid.includes('MES') || esModalidadMensual) return 'MODALIDAD MENSUAL (BASE 30D)';
    if (!unid.includes('HORA') && (unid.includes('DIARI') || unid === 'DIA' || unid === 'DÍA')) return 'MODALIDAD RENTAL DIARIO';
    if (unid.includes('FIJO') || unid.includes('SUMA ALZADA')) return 'NO APLICA (VALOR FIJO)';
    const hrs = Number(lMatch?.pisoMinimo || lMatch?.piso_minimo || lMatch?.horas_minimas || lMatch?.cantidad_horas || (Number(its?.horas_minimas_pactadas) > 0 ? its.horas_minimas_pactadas : 8));
    return `${hrs} HORAS DIARIAS`;
  };

  const formatearValorHoraEquipo = (eqObj, lMatch, jMatch) => {
    if (esValorFijo) return '— (VALOR FIJO)';
    const unid = String(lMatch?.unidad || lMatch?.unidad_cobro || '').toUpperCase();
    if ((unid.includes('FIJO') || unid.includes('SUMA ALZADA')) && !unid.includes('DIARI') && !unid.includes('MES')) return '— (VALOR FIJO)';
    const lCompatible = lMatch && esCompatibleFamiliaEquipo(lMatch, eqObj);
    const val = Number(
      (eqObj?.valor_hora !== undefined && eqObj?.valor_hora !== null && Number(eqObj.valor_hora) > 0)
        ? eqObj.valor_hora
        : ((lCompatible ? (lMatch.valorUnitario || lMatch.precio_unitario || lMatch.valor_unitario) : 0) || jMatch?.tarifa_hora || (lMatch?.valorUnitario || lMatch?.precio_unitario || lMatch?.valor_unitario) || valorHora || 0)
    );
    if (unid.includes('MES') || esModalidadMensual) return `$${formatCLP(val)} / MES`;
    return `$${formatCLP(val)}`;
  };
```

* **Replacement exacto:**
```javascript
  const formatearHrsMinEquipo = (eqObj, lMatch) => {
    const unid = String(lMatch?.unidad || lMatch?.unidad_cobro || lineaMensual?.unidad || '').toUpperCase();
    const esHorasMes = unid.includes('MES') && (unid.includes('HORA') || unid.includes('MINIMA') || unid.includes('MÍNIMA') || unid.includes('BOLSA'));
    if (esHorasMes) {
      const hrsMes = Number(
        lMatch?.pisoMinimo || lMatch?.piso_minimo || lMatch?.horas_minimas || lMatch?.cantidad_horas ||
        lineaMensual?.pisoMinimo || lineaMensual?.cantidad_horas ||
        crmV1?.horas_mes_minimas ||
        (Number(its?.horas_minimas_pactadas) > 12 ? its.horas_minimas_pactadas : 180)
      ) || 180;
      return `${hrsMes} HORAS MENSUALES`;
    }
    if (eqObj?.horas_minimas && eqObj.horas_minimas !== 'MODALIDAD MENSUAL') return eqObj.horas_minimas;
    if (esValorFijo) return 'NO APLICA (VALOR FIJO)';
    if (unid.includes('MES') || esModalidadMensual) return 'MODALIDAD MENSUAL (BASE 30D)';
    if (!unid.includes('HORA') && (unid.includes('DIARI') || unid === 'DIA' || unid === 'DÍA')) return 'MODALIDAD RENTAL DIARIO';
    if (unid.includes('FIJO') || unid.includes('SUMA ALZADA')) return 'NO APLICA (VALOR FIJO)';
    const hrs = Number(lMatch?.pisoMinimo || lMatch?.piso_minimo || lMatch?.horas_minimas || lMatch?.cantidad_horas || (Number(its?.horas_minimas_pactadas) > 0 ? its.horas_minimas_pactadas : 8));
    return `${hrs} HORAS DIARIAS`;
  };

  const formatearValorHoraEquipo = (eqObj, lMatch, jMatch) => {
    if (esValorFijo) return '— (VALOR FIJO)';
    const unid = String(lMatch?.unidad || lMatch?.unidad_cobro || lineaMensual?.unidad || '').toUpperCase();
    if ((unid.includes('FIJO') || unid.includes('SUMA ALZADA')) && !unid.includes('DIARI') && !unid.includes('MES')) return '— (VALOR FIJO)';
    const lCompatible = lMatch && esCompatibleFamiliaEquipo(lMatch, eqObj);
    const val = Number(
      (eqObj?.valor_hora !== undefined && eqObj?.valor_hora !== null && Number(eqObj.valor_hora) > 0)
        ? eqObj.valor_hora
        : ((lCompatible ? (lMatch.valorUnitario || lMatch.precio_unitario || lMatch.valor_unitario) : 0) || jMatch?.tarifa_hora || (lMatch?.valorUnitario || lMatch?.precio_unitario || lMatch?.valor_unitario) || valorHora || 0)
    );
    const esHorasMes = unid.includes('MES') && (unid.includes('HORA') || unid.includes('MINIMA') || unid.includes('MÍNIMA') || unid.includes('BOLSA'));
    if (esHorasMes) return `$${formatCLP(val)} / HR`;
    if (unid.includes('MES') || esModalidadMensual) return `$${formatCLP(val)} / MES`;
    if (!unid.includes('HORA') && (unid.includes('DIARI') || unid === 'DIA' || unid === 'DÍA')) return `$${formatCLP(val)} / DÍA`;
    return `$${formatCLP(val)} / HR`;
  };
```

---

## Paso 4: Editar `asignacionRecursosController.js`, `reportDiarioController.js` y `edpPdfService.js` (Caso Royal `006`)

### 4.1. `ejecucion/backend_remoto/src/controllers/asignacionRecursosController.js` (líneas `644-660`)
Archivo: [asignacionRecursosController.js](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/ejecucion/backend_remoto/src/controllers/asignacionRecursosController.js)

* **Target exacto:**
```javascript
            if (relId && prevEquiposRes.rows.some(r => r.id_rel_equipo === relId)) {
                usedRelEquipoIds.add(relId);
                await client.query(`
                    UPDATE tpry_rel_equipo 
                    SET rol_equipo = $1, seccion_asignacion = 'PRINCIPAL', genera_report_diario = true,
                        fecha_plan_ini = $2, fecha_plan_fin = $3,
                        estado_real = 'PROGRAMADO', fecha_actualizacion = NOW()
                    WHERE id_rel_equipo = $4;
                `, [rol, fIni, fFin, relId]);
            } else {
                const ins = await client.query(`
                    INSERT INTO tpry_rel_equipo (id_proyecto, id_equipo, rol_equipo, seccion_asignacion, genera_report_diario, fecha_plan_ini, fecha_plan_fin, estado_real, id_user_creacion)
                    VALUES ($1, $2, $3, 'PRINCIPAL', true, $4, $5, 'PROGRAMADO', $6)
                    RETURNING id_rel_equipo;
                `, [idPry, eqId, rol, fIni, fFin, userId]);
                if (ins.rows[0]) usedRelEquipoIds.add(ins.rows[0].id_rel_equipo);
            }
```

* **Replacement exacto:**
```javascript
            const esRolTransporteAux = /(CAMA\s*BAJA|TRACTO|CAMIONETA|FLETE|TRASLADO|ESCOLTA)/i.test(String(rol || ''));
            const seccionFinal = esRolTransporteAux ? 'TRASLADO_AUXILIAR' : 'PRINCIPAL';
            const generaRepFinal = !esRolTransporteAux;

            if (relId && prevEquiposRes.rows.some(r => r.id_rel_equipo === relId)) {
                usedRelEquipoIds.add(relId);
                await client.query(`
                    UPDATE tpry_rel_equipo 
                    SET rol_equipo = $1, seccion_asignacion = $5, genera_report_diario = $6,
                        fecha_plan_ini = $2, fecha_plan_fin = $3,
                        estado_real = 'PROGRAMADO', fecha_actualizacion = NOW()
                    WHERE id_rel_equipo = $4;
                `, [rol, fIni, fFin, relId, seccionFinal, generaRepFinal]);
            } else {
                const ins = await client.query(`
                    INSERT INTO tpry_rel_equipo (id_proyecto, id_equipo, rol_equipo, seccion_asignacion, genera_report_diario, fecha_plan_ini, fecha_plan_fin, estado_real, id_user_creacion)
                    VALUES ($1, $2, $3, $7, $8, $4, $5, 'PROGRAMADO', $6)
                    RETURNING id_rel_equipo;
                `, [idPry, eqId, rol, fIni, fFin, userId, seccionFinal, generaRepFinal]);
                if (ins.rows[0]) usedRelEquipoIds.add(ins.rows[0].id_rel_equipo);
            }
```

### 4.2. `ejecucion/backend_remoto/src/controllers/reportDiarioController.js` (líneas `983-996`)
Archivo: [reportDiarioController.js](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/ejecucion/backend_remoto/src/controllers/reportDiarioController.js)

* **Target exacto:**
```javascript
  const eqRes = await dbClient.query(
    `SELECT re.id_equipo,
            re.genera_report_diario,
            to_char(re.fecha_plan_ini AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_ini_cl,
            to_char(re.fecha_plan_fin AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_fin_cl
     FROM tpry_rel_equipo re
     WHERE re.id_proyecto = $1
       AND COALESCE(re.activo, true) = true
       AND COALESCE(re.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')`,
    [id_proyecto]
  );

  const equiposOperativos = eqRes.rows.filter(eq => eq.genera_report_diario !== false);
```

* **Replacement exacto:**
```javascript
  const eqRes = await dbClient.query(
    `SELECT re.id_equipo,
            re.rol_equipo,
            re.seccion_asignacion,
            re.genera_report_diario,
            to_char(re.fecha_plan_ini AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_ini_cl,
            to_char(re.fecha_plan_fin AT TIME ZONE 'America/Santiago', 'YYYY-MM-DD') AS fecha_fin_cl
     FROM tpry_rel_equipo re
     WHERE re.id_proyecto = $1
       AND COALESCE(re.activo, true) = true
       AND COALESCE(re.estado_real, 'PROGRAMADO') NOT IN ('CANCELADO', 'REEMPLAZADO')`,
    [id_proyecto]
  );

  const equiposOperativos = eqRes.rows.filter(eq =>
    eq.genera_report_diario !== false &&
    String(eq.seccion_asignacion || '').toUpperCase() !== 'TRASLADO_AUXILIAR' &&
    !/(CAMA\s*BAJA|TRACTO|CAMIONETA|FLETE|TRASLADO|ESCOLTA)/i.test(String(eq.rol_equipo || ''))
  );
```

### 4.3. `ejecucion/backend_remoto/src/services/edpPdfService.js` (líneas `264-270` y `692-712`)
Archivo: [edpPdfService.js](file:///d:/SGajardo/Google%20Drive/Antigravity/Grúas%20San%20Pablo/Propuesta%20Gestión%20Operación%20Grúas/ejecucion/backend_remoto/src/services/edpPdfService.js)

* **Edición A (líneas `264-270`):**
  * **Target exacto:**
```javascript
  let totalHorasBase = Math.max(0, Number((totalHorasFacturables - totalSobretiempo).toFixed(1)));
  if (horasMesMinimas > 0 && totalHorasFacturables > 0) {
    totalHorasBase = Number(Math.min(totalHorasFacturables, horasMesMinimas).toFixed(1));
    totalSobretiempo = Math.max(0, Number((totalHorasFacturables - totalHorasBase).toFixed(1)));
  }

  // Líneas de cobro en la tabla financiera
```
  * **Replacement exacto:**
```javascript
  let totalHorasBase = Math.max(0, Number((totalHorasFacturables - totalSobretiempo).toFixed(1)));
  if (horasMesMinimas > 0 && totalHorasFacturables > 0) {
    totalHorasBase = Number(Math.min(totalHorasFacturables, horasMesMinimas).toFixed(1));
    totalSobretiempo = Math.max(0, Number((totalHorasFacturables - totalHorasBase).toFixed(1)));
  }

  const fechasUnicasReports = new Set(
    reportsComerciales
      .map(r => String(r?.fecha_reporte_iso || r?.fecha_reporte || '').slice(0, 10))
      .filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f))
  );
  const diasUnicosRespaldados = fechasUnicasReports.size > 0
    ? fechasUnicasReports.size
    : Math.max(reportsComerciales.length, Number(edp?.dias_totales || 0));

  // Líneas de cobro en la tabla financiera
```

* **Edición B (líneas `692-711`, después de la Edición A serán ~`701-720`):**
  * **Target exacto:**
```javascript
  ` : `
  <table class="w-full" style="margin-bottom: 10px;">
    <tr>
      <td class="kpi-card" style="width: 24%;">
        <div class="lbl-mini">Jornadas Respaldadas</div>
        <div class="font-black font-mono text-dark" style="font-size: 14px;">${Math.max(reportsComerciales.length, Number(edp?.dias_totales || 0))} DÍAS</div>
      </td>
      <td style="width: 2%;"></td>
      <td class="kpi-card" style="width: 40%;">
        <div class="lbl-mini">Desglose Horas (Base + Sobretiempo)</div>
        <div class="font-black font-mono text-dark" style="font-size: 13.5px;">${totalHorasBase.toFixed(1)} HRS BASE + ${totalSobretiempo.toFixed(1)} HRS EXTRA</div>
      </td>
      <td style="width: 2%;"></td>
      <td class="kpi-card-amber" style="width: 32%;">
        <div class="lbl-mini" style="color: #b45309;">Total Horas Facturables</div>
        <div class="font-black font-mono text-amber" style="font-size: 14.5px;">= ${totalHorasFacturables.toFixed(1)} HRS FACTURABLES</div>
      </td>
    </tr>
  </table>
  `}
```
  * **Replacement exacto:**
```javascript
  ` : ((totalHorasFacturables === 0 && !detallesLista.some(it => String(it.unidad_cobro || it.unidad || '').toUpperCase().includes('HORA'))) ? `
  <table class="w-full" style="margin-bottom: 10px;">
    <tr>
      <td class="kpi-card" style="width: 28%;">
        <div class="lbl-mini">Días de Servicio en Faena</div>
        <div class="font-black font-mono text-dark" style="font-size: 14px;">${diasUnicosRespaldados || 1} ${(diasUnicosRespaldados || 1) === 1 ? 'DÍA' : 'DÍAS'}</div>
      </td>
      <td style="width: 2%;"></td>
      <td class="kpi-card" style="width: 38%;">
        <div class="lbl-mini">Modalidad Contractual</div>
        <div class="font-black font-mono text-dark" style="font-size: 13px;">VALOR FIJO / SUMA ALZADA</div>
      </td>
      <td style="width: 2%;"></td>
      <td class="kpi-card-amber" style="width: 30%;">
        <div class="lbl-mini" style="color: #b45309;">Respaldo Operativo</div>
        <div class="font-black font-mono text-amber" style="font-size: 12.5px;">${reportsComerciales.length > 0 ? `${reportsComerciales.length} ${reportsComerciales.length === 1 ? 'REGISTRO VALIDADO' : 'REGISTROS VALIDADOS'}` : 'SEGÚN COTIZACIÓN'}</div>
      </td>
    </tr>
  </table>
  ` : `
  <table class="w-full" style="margin-bottom: 10px;">
    <tr>
      <td class="kpi-card" style="width: 24%;">
        <div class="lbl-mini">Jornadas Respaldadas</div>
        <div class="font-black font-mono text-dark" style="font-size: 14px;">${diasUnicosRespaldados} ${diasUnicosRespaldados === 1 ? 'DÍA' : 'DÍAS'}</div>
      </td>
      <td style="width: 2%;"></td>
      <td class="kpi-card" style="width: 40%;">
        <div class="lbl-mini">Desglose Horas (Base + Sobretiempo)</div>
        <div class="font-black font-mono text-dark" style="font-size: 13.5px;">${totalHorasBase.toFixed(1)} HRS BASE + ${totalSobretiempo.toFixed(1)} HRS EXTRA</div>
      </td>
      <td style="width: 2%;"></td>
      <td class="kpi-card-amber" style="width: 32%;">
        <div class="lbl-mini" style="color: #b45309;">Total Horas Facturables</div>
        <div class="font-black font-mono text-amber" style="font-size: 14.5px;">= ${totalHorasFacturables.toFixed(1)} HRS FACTURABLES</div>
      </td>
    </tr>
  </table>
  `)}
```

---

## Paso 5: Verificación Sintáctica, Sincronización Total MD5 DEV/PROD y Reinicio `nodeadmin`

1. **Chequeo sintáctico local obligatorio (`exit code 0` en todos):**
```powershell
node --check "ejecucion/backend_remoto/src/models/proyectoModel.js"
node --check "ejecucion/backend_remoto/src/services/motorValorizacionService.js"
node --check "ejecucion/backend_remoto/src/utils/lineaCobroUnico.js"
node --check "ejecucion/backend_remoto/src/controllers/itsController.js"
node --check "ejecucion/backend_remoto/src/services/itsPdfService.js"
node --check "ejecucion/backend_remoto/src/controllers/asignacionRecursosController.js"
node --check "ejecucion/backend_remoto/src/controllers/reportDiarioController.js"
node --check "ejecucion/backend_remoto/src/services/edpPdfService.js"
```

2. **Subida y Sincronización Total a DEV y PROD (`NodeSSH`):**
   Subir los **8 archivos anteriores** (incluyendo `utils/lineaCobroUnico.js` para eliminar el desfase en PROD) tanto a:
   * DEV: `/home/nodeadmin/proyectos/lean-services-gsp/src/...`
   * PROD: `/home/nodeadmin/proyectos/lean-services-gsp-prod/src/...`
   * Ejecutar `chown nodeadmin:nodeadmin` sobre los archivos subidos.
   * Reiniciar procesos exclusivamente como `nodeadmin`:
     * `su - nodeadmin -c "pm2 restart 10"`
     * `su - nodeadmin -c "pm2 restart 13"`
   * **Auditar `md5sum`** de los 8 archivos en Local, DEV y PROD confirmando **100% de coincidencia exacta**.

---

## Paso 6: Saneamiento de Royal `006` (`RYL-2611-00006`, `id_proyecto = 130`) y Pruebas de Certificación PDF

1. **Saneamiento puntual de `RYL-2611-00006` (`id_proyecto = 130`) en `sch_leangsp_prod`:**
   * Actualizar `id_rel_equipo = 92` (`Cama Baja #1`, `id_equipo = 79`) a `seccion_asignacion = 'TRASLADO_AUXILIAR', genera_report_diario = false`.
   * Invocar `POST http://127.0.0.1:3016/api/operaciones/report/245/anular` con Firma FES (`motivo: 'Saneamiento Caso 006 Royal: Report automático sobre camión Cama Baja de traslado'`), dejando activo solo el report `244` (`PAD-28`, `2026-11-23`).
   * **Recordatorio estricto:** NO tocar en BD el proyecto `184` (`RYL-2612-00009`).

2. **Verificación Empírica de PDFs en PROD (`pdftotext` sobre respuestas HTTP `200` de `127.0.0.1:3016`):**
   * **Metco `007` (`GET /api/its/preview-pdf/36`):** Verificar con `pdftotext` que aparezca **`180 HORAS MENSUALES`** y **`$58.000 / HR`** (y cero aparición de `58.000 / MES`).
   * **Royal `006` (`GET /api/operaciones/edp/130/pdf`):** Verificar con `pdftotext` que aparezca **`1 DÍA`**, **`VALOR FIJO / SUMA ALZADA`** y **`1 REGISTRO VALIDADO`** (cero `2 DÍAS` y cero `0.0 HRS BASE`).
   * **Cotización `Valor Fijo Diario` (en DEV o previsualización sin mutar `184`):** Verificar que `5 Días corridos` × `$80.000 / día` imprima `$400.000` por plataforma y que `lineaCobroUnico.js` en PROD preserve `cantidad_dias = 5`.
