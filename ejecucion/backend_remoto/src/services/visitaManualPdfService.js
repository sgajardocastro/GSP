/**
 * visitaManualPdfService.js
 * Generador de Formulario PDF Oficial A4 Imprimible para Visita Técnica a Terreno (Levantamiento Manual)
 * Basado en Template 80 (tsrv_templates / Template_Visita_Terreno.json)
 * Spec Canónica: SPEC-016 §33 (REQ-1240)
 * Compilación: wkhtmltopdf (xvfb-run en Linux) sin prefijos de esquema SQL.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { exec } = require('child_process');
const { v4: uuidv4 } = require('uuid');
const pool = require('../config/postgresPool');

const TEMPLATE_80_CANONICAL_SEED = {
  "segmentos": [
    {
      "label": "1. DATOS GENERALES DEL SERVICIO",
      "attributes": [
        {
          "type": "textField",
          "label": "NOMBRE DE LA OBRA",
          "nullable": false,
          "roles": [
            "SYSTEM"
          ]
        },
        {
          "type": "textField",
          "label": "DIRECCION DE LA OBRA",
          "nullable": false,
          "roles": [
            "SYSTEM"
          ]
        },
        {
          "type": "textField",
          "label": "REFERENCIA DE LA DIRECCION",
          "nullable": true,
          "roles": [
            "SYSTEM"
          ]
        },
        {
          "type": "geoLocation",
          "label": "GEOLOCALIZACION OBRA",
          "nullable": true,
          "roles": [
            "SYSTEM"
          ]
        },
        {
          "type": "textField",
          "label": "CONTACTO EN TERRENO",
          "nullable": false,
          "roles": [
            "SYSTEM"
          ]
        },
        {
          "type": "textField",
          "label": "N° TELEFONO (CONTACTO EN TERRENO)",
          "nullable": false,
          "roles": [
            "SYSTEM"
          ]
        },
        {
          "type": "textField",
          "label": "CORREO ELECTRONICO CONTACTO EN TERRENO",
          "nullable": false,
          "roles": [
            "SYSTEM"
          ]
        },
        {
          "type": "textField",
          "label": "COMENTARIOS DEL COORDINADOR",
          "nullable": true,
          "roles": [
            "SYSTEM"
          ]
        }
      ]
    },
    {
      "label": "2. DATOS ESPECIFICOS DEL SERVICIO",
      "attributes": [
        {
          "type": "textField",
          "label": "EQUIPO A DEFINIR",
          "nullable": false
        },
        {
          "type": "photoCheck",
          "label": "EL SERVICIO REQUIERE DE UN RIGGER",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        }
      ]
    },
    {
      "label": "3. DATOS TECNICOS DE LA RUTA",
      "attributes": [
        {
          "type": "textField",
          "label": "RUTA VISITA A TERRENO (DESDE)",
          "nullable": false
        },
        {
          "type": "textField",
          "label": "RUTA VISITA A TERRENO (HASTA)",
          "nullable": false
        },
        {
          "type": "photoCheck",
          "label": "EXISTENCIA DE ROMANAS EN EL TRAYECTO",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "CUESTAS PRONUNCIADAS",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "ASFALTO",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "number",
          "label": "CANTIDAD KILOMETROS (ASFALTO)",
          "nullable": true
        },
        {
          "type": "photoCheck",
          "label": "RIPIO",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "number",
          "label": "CANTIDAD KILOMETROS (RIPIO)",
          "nullable": true
        },
        {
          "type": "labelLine",
          "text": "INDICAR SI EN EL TRAYECTO HACIA LA OBRA Y DENTRO DE LA OBRA MISMA EXISTEN PUENTES DE MADERA A CONSIDERAR:"
        },
        {
          "type": "photoCheck",
          "label": "EXISTEN PUENTES DE MADERA",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "number",
          "label": "CANTIDAD DE PUENTES DE MADERA",
          "nullable": true
        },
        {
          "type": "textField",
          "label": "DIMENSIONES",
          "nullable": true
        },
        {
          "type": "textField",
          "label": "MATERIAL DE VIGAS",
          "nullable": true
        },
        {
          "type": "photoCheck",
          "label": "EXISTENCIA DE RAMAS DE ARBOLES Y/O ARBOLES EN LA RUTA",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "textField",
          "label": "ALTURA/MEDIDAS (ARBOLES)",
          "nullable": true
        },
        {
          "type": "photoCheck",
          "label": "EXISTENCIA DE CABLES DE TENDIDO ELECTRICO BAJO EN LA RUTA",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "CAMINO FORESTAL",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "LA OBRA ESTA UBICADA EN LA MACROZONA SUR",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "ZONA ROJA",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "SUPERFICIE DE ACCESO AL SERVICIO SE ENCUENTRA EN BUENAS CONDICIONES",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "SE RECOMIENDA UN MEJORAMIENTO O REFUERZO PARA LOS ACCESOS AL SERVICIO",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        }
      ]
    },
    {
      "label": "4. DATOS TECNICOS DEL ESPACIO DE TRABAJO",
      "attributes": [
        {
          "type": "photoCheck",
          "label": "ESPACIO DE TRABAJO PARA EL SERVICIO CUENTA CON EL ESPACIO SUFICIENTE PARA REALIZAR EL SERVICIO",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "CONDICIONES DEL TERRENO SON FAVORABLES PARA EJECUTAR EL SERVICIO",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "comboBox",
          "nullable": false,
          "values": {
            "quest": "DETALLAR QUE TIPO DE SUELO SE POSICIONARA EL EQUIPO",
            "selected": null,
            "options": [
              {
                "value": "NATURAL",
                "label": "NATURAL"
              },
              {
                "value": "ASFALTO",
                "label": "ASFALTO"
              },
              {
                "value": "HORMIGON",
                "label": "HORMIGON"
              },
              {
                "value": "BASE ESTABILIZADORA COMPACTADA",
                "label": "BASE ESTABILIZADORA COMPACTADA"
              },
              {
                "value": "OTRO",
                "label": "OTRO"
              }
            ]
          }
        },
        {
          "type": "textField",
          "label": "OTRO TIPO DE SUELO (ESPECIFICAR)",
          "nullable": true
        },
        {
          "type": "photoCheck",
          "label": "EXISTENCIA DE TUBERIAS SUBTERRANEAS EN ZONA PARA ARMAR EQUIPO",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "BASES ESTABILIZADORAS ESTANDAR SON LAS ADECUADAS PARA EL SERVICIO",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "EXISTE TENDIDO ELECTRICO EN EL RADIO DEL SERVICIO",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "SE CUENTA CON LA ILUMINACION SUFICIENTE EN EL AREA DE TRABAJO/TRANSITO",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "ZONA DE TRABAJO EXISTEN ARBOLES/VEGETACION O ELEMENTOS QUE DIFICULTEN EL SERVICIO",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "EXISTEN ELEMENTOS QUE DIFICULTEN LA VISIBILIDAD DE LA MANIOBRA A EJECUTAR EN LA ZONA DE TRABAJO",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "photoCheck",
          "label": "ES CONDICIONANTE EL CLIMA SEGÚN EL SERVICIO A REALIZAR",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        }
      ]
    },
    {
      "label": "5. DATOS TECNICOS DE IZAJE",
      "attributes": [
        {
          "type": "textField",
          "label": "TIPO DE CARGA",
          "nullable": false
        },
        {
          "type": "decimal",
          "label": "PESO DE LA CARGA",
          "cantiDec": 2,
          "nullable": false
        },
        {
          "type": "textField",
          "label": "VOLUMEN DE CARGA",
          "nullable": false
        },
        {
          "type": "decimal",
          "label": "RADIO MINIMO DE TRABAJO",
          "cantiDec": 2,
          "nullable": false
        },
        {
          "type": "decimal",
          "label": "RADIO MAXIMO DE TRABAJO",
          "cantiDec": 2,
          "nullable": false
        },
        {
          "type": "decimal",
          "label": "ALTURA DE TRABAJO",
          "cantiDec": 2,
          "nullable": false
        },
        {
          "type": "photoCheck",
          "label": "CARGA CUENTA CON TOMAS DE IZAJE",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "comboBox",
          "nullable": true,
          "values": {
            "quest": "ESTADO DE TOMAS DE IZAJE",
            "selected": null,
            "options": [
              {
                "value": "BUENO",
                "label": "BUENO"
              },
              {
                "value": "REGULAR",
                "label": "REGULAR"
              },
              {
                "value": "MALO",
                "label": "MALO"
              }
            ]
          }
        },
        {
          "type": "textField",
          "label": "FORMA EN LA QUE SE TOMARA LA CARGA",
          "nullable": false
        },
        {
          "type": "textField",
          "label": "PUNTOS DE AMARRE",
          "nullable": false
        },
        {
          "type": "textField",
          "label": "TIPO DE MANIOBRA DE IZAJE A REALIZAR",
          "nullable": false
        },
        {
          "type": "photoCheck",
          "label": "MANIOBRA A REALIZAR ES MANIOBRA TANDEM",
          "default": "",
          "options": [
            {
              "id": "SI",
              "label": "SI"
            },
            {
              "id": "NO",
              "label": "NO"
            }
          ],
          "nullable": false,
          "galeria": [],
          "obs": ""
        },
        {
          "type": "decimal",
          "label": "RADIOS MINIMOS DE CADA GRUA",
          "cantiDec": 2,
          "nullable": true
        },
        {
          "type": "decimal",
          "label": "RADIOS MAXIMOS DE CADA GRUA",
          "cantiDec": 2,
          "nullable": true
        },
        {
          "type": "photoCapture",
          "label": "REGISTRO FOTOGRAFICO IZAJE",
          "compression": 50,
          "maxFotos": 3,
          "obs": "",
          "galeria": [],
          "nullable": true
        }
      ]
    },
    {
      "label": "6. CROQUIS ADICIONAL",
      "attributes": [
        {
          "type": "labelLine",
          "text": "DIMENSIONES DE LA CARGA"
        },
        {
          "type": "decimal",
          "label": "ALTO (CARGA)",
          "cantiDec": 2,
          "nullable": false
        },
        {
          "type": "decimal",
          "label": "ANCHO (CARGA)",
          "cantiDec": 2,
          "nullable": false
        },
        {
          "type": "decimal",
          "label": "LARGO (CARGA)",
          "cantiDec": 2,
          "nullable": false
        },
        {
          "type": "labelLine",
          "text": "RADIO DE TRABAJO"
        },
        {
          "type": "decimal",
          "label": "RADIO DE TRABAJO",
          "cantiDec": 2,
          "nullable": false
        },
        {
          "type": "decimal",
          "label": "LARGO Y ALTO",
          "cantiDec": 2,
          "nullable": false
        },
        {
          "type": "photoCapture",
          "label": "FOTOGRAFIAS DE LA CARGA",
          "compression": 50,
          "maxFotos": 3,
          "obs": "",
          "galeria": [],
          "nullable": true
        }
      ]
    },
    {
      "label": "7. DATOS DE IMPLEMENTOS PARA EL SERVICIO",
      "attributes": [
        {
          "type": "textField",
          "label": "ESTROBOS DE ACERO (Capacidad / Cantidad / Largo)",
          "nullable": true
        },
        {
          "type": "textField",
          "label": "ESLINGAS SINTETICAS (Capacidad / Cantidad / Largo)",
          "nullable": true
        },
        {
          "type": "textField",
          "label": "GRILLETES LIRA / RECTOS (Capacidad / Cantidad)",
          "nullable": true
        },
        {
          "type": "textField",
          "label": "PULPOS DE CADENA (Capacidad / Ramales / Largo)",
          "nullable": true
        },
        {
          "type": "textField",
          "label": "CADENAS DE IZAJE (Capacidad / Cantidad / Largo)",
          "nullable": true
        },
        {
          "type": "textField",
          "label": "BALANCINES / VIGAS DE IZAJE (Capacidad / Toneladas)",
          "nullable": true
        },
        {
          "type": "textField",
          "label": "CANASTILLO ALZA HOMBRES (Capacidad / Personas)",
          "nullable": true
        },
        {
          "type": "textField",
          "label": "OTROS ACCESORIOS O APAREJOS ESPECIALES",
          "nullable": true
        },
        {
          "type": "textArea",
          "label": "OBSERVACIONES GENERALES DE APAREJOS & IZAJE",
          "nullable": true
        }
      ]
    },
    {
      "label": "8. RECOMENDACIÓN Y PACTOS CON EL CLIENTE",
      "attributes": [
        {
          "type": "textArea",
          "label": "RECOMENDACIÓN Y PACTOS",
          "nullable": true
        },
        {
          "type": "photoCapture",
          "label": "FOTOGRAFIAS DE MEJORAS A REALIZAR",
          "compression": 50,
          "maxFotos": 3,
          "obs": "",
          "galeria": [],
          "nullable": true
        },
        {
          "type": "signature",
          "label": "FIRMA DEL CLIENTE",
          "nullable": true
        }
      ]
    }
  ]
};

const EMISORES_MAP = {
  9: { nombre: 'ARRIENDO SAN PABLO EIRL', logo: 'logo-sanpablo.png', rut: '52.004.162-1' },
  7: { nombre: 'BESTMAQ ARRIENDOS SPA', logo: 'logo-bestmaq.png', rut: '76.000.000-0' },
  8: { nombre: 'LOGÍSTICA DEL SUR SPA', logo: 'logo-logistica.png', rut: '76.000.000-0' },
  11: { nombre: 'ROYAL RENTAL SPA', logo: 'logo-royal.png', rut: '76.000.000-0' }
};

function resolveLogoBase64(idEmpresa = 9) {
  const info = EMISORES_MAP[Number(idEmpresa)] || EMISORES_MAP[9];
  const candidatos = [
    path.join(process.cwd(), 'public', info.logo),
    path.join('/home/nodeadmin/proyectos/lean-services-gsp/public', info.logo),
    path.join(process.cwd(), 'public', 'logo-sanpablo.png'),
    path.join('/home/nodeadmin/proyectos/lean-services-gsp/public', 'logo-sanpablo.png')
  ];
  for (const p of candidatos) {
    try {
      if (fs.existsSync(p) && fs.statSync(p).isFile()) {
        const b64 = fs.readFileSync(p).toString('base64');
        return `data:image/png;base64,${b64}`;
      }
    } catch (_) {}
  }
  return '';
}

function escapeHtml(val) {
  if (val === null || val === undefined) return '';
  return String(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cloneJson(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function getPrefillValue(attr, prefill = {}) {
  if (!prefill || !prefill.hasProyecto) return '';
  const titulo = String(attr.label || attr.values?.quest || attr.text || '').toUpperCase();
  if (titulo.includes('NOMBRE DE LA OBRA')) return prefill.obra_nombre || '';
  if (titulo.includes('DIRECCION DE LA OBRA') || (titulo.includes('DIRECCION') && !titulo.includes('REFERENCIA'))) {
    return prefill.obra_direccion || '';
  }
  if (titulo.includes('CONTACTO EN TERRENO')) return prefill.contacto_nombre || '';
  if (titulo.includes('TELEFONO') || titulo.includes('TELÉFONO')) return prefill.contacto_telefono || '';
  if (titulo.includes('CORREO') || titulo.includes('EMAIL')) return prefill.contacto_email || '';
  if (titulo.includes('COMENTARIOS DEL COORDINADOR')) return prefill.observaciones_visita || '';
  return '';
}

function renderAttributeRow(attr, prefill = {}) {
  const type = String(attr.type || 'textField');
  const tituloRaw = attr.label || attr.values?.quest || attr.text || '';
  const titulo = escapeHtml(tituloRaw);
  const prefillVal = escapeHtml(getPrefillValue(attr, prefill));

  if (type === 'labelLine') {
    return `
      <div class="label-line">
        ${titulo}
      </div>
    `;
  }

  if (type === 'comboBox') {
    const options = Array.isArray(attr.values?.options) ? attr.values.options : [];
    const checkboxesHtml = options
      .map(opt => `<span class="chk-opt"><span class="box"></span> ${escapeHtml(opt.label || opt.value || '')}</span>`)
      .join('');
    return `
      <div class="field-row">
        <div class="field-label">${titulo}</div>
        <div class="field-options">${checkboxesHtml}</div>
      </div>
    `;
  }

  if (type === 'photoCheck') {
    const opts = Array.isArray(attr.options) && attr.options.length > 0
      ? attr.options
      : [{ id: 'SI', label: 'SÍ' }, { id: 'NO', label: 'NO' }];
    const checkboxesHtml = opts
      .map(opt => `<span class="chk-opt"><span class="box"></span> ${escapeHtml(opt.label || opt.id || '')}</span>`)
      .join('');
    return `
      <div class="field-row check-row">
        <div class="field-label-check">${titulo}</div>
        <div class="field-check-boxes">${checkboxesHtml}</div>
        <div class="field-check-obs">Obs: <span class="obs-line"></span></div>
      </div>
    `;
  }

  if (type === 'geoLocation') {
    const latStr = prefill?.lat != null && prefill?.lat !== '' ? escapeHtml(prefill.lat) : '';
    const lngStr = prefill?.lng != null && prefill?.lng !== '' ? escapeHtml(prefill.lng) : '';
    return `
      <div class="field-row">
        <div class="field-label">${titulo}</div>
        <div class="geo-grid">
          <div class="write-box-inline"><span class="mini-lbl">Latitud:</span> ${latStr || '&nbsp;'}</div>
          <div class="write-box-inline"><span class="mini-lbl">Longitud:</span> ${lngStr || '&nbsp;'}</div>
        </div>
      </div>
    `;
  }

  if (type === 'textArea') {
    return `
      <div class="textarea-block">
        <div class="field-label">${titulo}</div>
        <div class="lined-box">
          <div class="line-rule"></div>
          <div class="line-rule"></div>
          <div class="line-rule"></div>
          <div class="line-rule"></div>
        </div>
      </div>
    `;
  }

  if (type === 'photoCapture') {
    return `
      <div class="photo-note-row">
        <span class="field-label-inline">${titulo}:</span>
        <span class="photo-hint">Capturar evidencia fotográfica en terreno (adjuntar hasta 3 fotos al digitalizar en Control de Flota)</span>
        <span class="chk-opt"><span class="box"></span> Tomada</span>
      </div>
    `;
  }

  if (type === 'signature') {
    // La firma física se consolida al cierre del Segmento 8 en el bloque doble de firmas.
    return '';
  }

  if (type === 'number' || type === 'decimal') {
    return `
      <div class="field-row compact-input-row">
        <div class="field-label-check">${titulo}</div>
        <div class="write-box write-box-num">&nbsp;</div>
      </div>
    `;
  }

  // textField por defecto
  return `
    <div class="field-row">
      <div class="field-label">${titulo}</div>
      <div class="write-box">${prefillVal || '&nbsp;'}</div>
    </div>
  `;
}

function buildPlantillaVisitaHtml({ templateData, prefill = {}, idEmpresa = 9 }) {
  const logoDataUri = resolveLogoBase64(idEmpresa);
  const emisor = EMISORES_MAP[Number(idEmpresa)] || EMISORES_MAP[9];
  const segmentos = Array.isArray(templateData?.segmentos) ? templateData.segmentos : [];

  const segmentosHtml = segmentos.map((seg, idx) => {
    const segNum = idx + 1;
    const attrs = Array.isArray(seg.attributes) ? seg.attributes : [];
    const attrsHtml = attrs.map(attr => renderAttributeRow(attr, prefill)).join('\n');

    const extraCroquis = segNum === 6 ? `
      <div class="croquis-container">
        <div class="croquis-title">CROQUIS MANUAL DE POSICIONAMIENTO, RADIO DE GIRO Y OBSTÁCULOS EN FAENA</div>
        <div class="croquis-grid"></div>
      </div>
    ` : '';

    return `
      <div class="segment-block">
        <div class="segment-header">${escapeHtml(seg.label || `SEGMENTO ${segNum}`)}</div>
        <div class="segment-body">
          ${attrsHtml}
          ${extraCroquis}
        </div>
      </div>
    `;
  }).join('\n');

  const folioTxt = prefill?.codi_proyecto ? escapeHtml(prefill.codi_proyecto) : '_____________________';
  const clienteTxt = prefill?.cliente_nombre ? escapeHtml(prefill.cliente_nombre) : '__________________________________________';
  const rutTxt = prefill?.cliente_rut ? escapeHtml(prefill.cliente_rut) : '___________________';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>Formulario Oficial de Visita Técnica a Terreno</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: Arial, Helvetica, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 0;
      font-size: 9px;
      line-height: 1.3;
    }
    .doc-header {
      width: 100%;
      border: 1.5px solid #0f172a;
      border-collapse: collapse;
      margin-bottom: 8px;
    }
    .doc-header td {
      border: 1px solid #334155;
      padding: 5px 7px;
      vertical-align: middle;
    }
    .logo-cell {
      width: 22%;
      text-align: center;
      background: #ffffff;
    }
    .logo-cell img {
      max-height: 44px;
      max-width: 130px;
    }
    .title-cell {
      width: 53%;
      text-align: center;
      background: #f8fafc;
    }
    .title-main {
      font-size: 11px;
      font-weight: bold;
      letter-spacing: 0.4px;
      color: #0f172a;
      text-transform: uppercase;
    }
    .title-sub {
      font-size: 8px;
      color: #475569;
      margin-top: 2px;
      text-transform: uppercase;
    }
    .meta-cell {
      width: 25%;
      font-size: 8px;
      line-height: 1.45;
      background: #ffffff;
    }
    .meta-top-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
    }
    .meta-top-table td {
      border: 1px solid #94a3b8;
      padding: 4px 6px;
      font-size: 8.5px;
    }
    .meta-lbl {
      font-weight: bold;
      background: #f1f5f9;
      width: 16%;
      color: #1e293b;
    }
    .segment-block {
      border: 1px solid #334155;
      margin-bottom: 7px;
      page-break-inside: avoid;
    }
    .segment-header {
      background: #1e293b;
      color: #ffffff;
      font-weight: bold;
      font-size: 9px;
      padding: 4px 7px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }
    .segment-body {
      padding: 5px 7px;
    }
    .label-line {
      background: #f1f5f9;
      border-left: 3px solid #0f172a;
      padding: 3px 6px;
      font-weight: bold;
      font-size: 8.5px;
      color: #0f172a;
      margin: 5px 0 4px 0;
      text-transform: uppercase;
    }
    .field-row {
      margin-bottom: 4px;
      padding-bottom: 3px;
      border-bottom: 1px dotted #cbd5e1;
    }
    .field-row:last-child {
      border-bottom: none;
      margin-bottom: 0;
    }
    .field-label {
      font-weight: bold;
      font-size: 8px;
      color: #1e293b;
      margin-bottom: 2px;
    }
    .write-box {
      border: 1px solid #94a3b8;
      min-height: 20px;
      padding: 3px 5px;
      background: #ffffff;
      font-size: 9px;
    }
    .compact-input-row {
      display: table;
      width: 100%;
    }
    .write-box-num {
      display: table-cell;
      width: 28%;
      min-height: 18px;
    }
    .check-row {
      display: table;
      width: 100%;
    }
    .field-label-check {
      display: table-cell;
      width: 52%;
      font-weight: bold;
      font-size: 8px;
      vertical-align: middle;
      padding-right: 6px;
    }
    .field-check-boxes {
      display: table-cell;
      width: 22%;
      vertical-align: middle;
      white-space: nowrap;
    }
    .field-check-obs {
      display: table-cell;
      width: 26%;
      font-size: 7.5px;
      color: #475569;
      vertical-align: middle;
    }
    .obs-line {
      display: inline-block;
      width: 78%;
      border-bottom: 1px solid #64748b;
      height: 10px;
    }
    .field-options {
      padding: 2px 0;
    }
    .chk-opt {
      display: inline-block;
      margin-right: 12px;
      font-size: 8px;
      font-weight: bold;
      color: #0f172a;
    }
    .box {
      display: inline-block;
      width: 10px;
      height: 10px;
      border: 1.2px solid #0f172a;
      vertical-align: -1px;
      margin-right: 3px;
      background: #ffffff;
    }
    .geo-grid {
      display: table;
      width: 100%;
    }
    .write-box-inline {
      display: table-cell;
      width: 50%;
      border: 1px solid #94a3b8;
      padding: 3px 5px;
      font-size: 8.5px;
    }
    .mini-lbl {
      font-weight: bold;
      color: #475569;
    }
    .textarea-block {
      margin-bottom: 5px;
    }
    .lined-box {
      border: 1px solid #94a3b8;
      padding: 2px 6px;
      background: #ffffff;
    }
    .line-rule {
      height: 18px;
      border-bottom: 1px dashed #cbd5e1;
    }
    .line-rule:last-child {
      border-bottom: none;
    }
    .photo-note-row {
      background: #f8fafc;
      border: 1px dashed #94a3b8;
      padding: 4px 6px;
      margin-top: 3px;
      font-size: 8px;
    }
    .field-label-inline {
      font-weight: bold;
      margin-right: 5px;
    }
    .photo-hint {
      color: #475569;
      margin-right: 10px;
    }
    .croquis-container {
      margin-top: 6px;
      border: 1px solid #334155;
      page-break-inside: avoid;
    }
    .croquis-title {
      background: #f1f5f9;
      padding: 3px 6px;
      font-weight: bold;
      font-size: 8px;
      border-bottom: 1px solid #94a3b8;
      text-align: center;
    }
    .croquis-grid {
      height: 65mm;
      background-color: #ffffff;
      background-image:
        linear-gradient(to right, #e2e8f0 1px, transparent 1px),
        linear-gradient(to bottom, #e2e8f0 1px, transparent 1px);
      background-size: 6mm 6mm;
    }
    .signatures-block {
      margin-top: 10px;
      border: 1.5px solid #0f172a;
      page-break-inside: avoid;
    }
    .sig-header {
      background: #0f172a;
      color: #ffffff;
      font-weight: bold;
      font-size: 9px;
      padding: 4px 7px;
      text-transform: uppercase;
      text-align: center;
    }
    .sig-table {
      width: 100%;
      border-collapse: collapse;
    }
    .sig-table td {
      width: 50%;
      padding: 8px 10px;
      vertical-align: top;
      border-right: 1px solid #94a3b8;
      font-size: 8.5px;
    }
    .sig-table td:last-child {
      border-right: none;
    }
    .sig-space {
      height: 46px;
      border-bottom: 1px solid #0f172a;
      margin-bottom: 5px;
    }
    .sig-line {
      margin-top: 4px;
      color: #334155;
    }
    .doc-footer {
      margin-top: 6px;
      text-align: center;
      font-size: 7.5px;
      color: #64748b;
    }
  </style>
</head>
<body>
  <table class="doc-header">
    <tr>
      <td class="logo-cell">
        ${logoDataUri ? `<img src="${logoDataUri}" alt="Logo" />` : `<strong>${escapeHtml(emisor.nombre)}</strong>`}
      </td>
      <td class="title-cell">
        <div class="title-main">Formulario Oficial de Visita Técnica a Terreno</div>
        <div class="title-sub">Levantamiento Manual en Faena — Carga y Digitalización en Control de Flota</div>
      </td>
      <td class="meta-cell">
        <strong>Código:</strong> TMPL-80 (Manual)<br/>
        <strong>Folio OT/Oport.:</strong> ${folioTxt}<br/>
        <strong>Fecha:</strong> ____/____/202__
      </td>
    </tr>
  </table>

  <table class="meta-top-table">
    <tr>
      <td class="meta-lbl">Cliente / Mandante:</td>
      <td style="width: 44%;">${clienteTxt}</td>
      <td class="meta-lbl">RUT Cliente:</td>
      <td style="width: 24%;">${rutTxt}</td>
    </tr>
    <tr>
      <td class="meta-lbl">Inspector GSP:</td>
      <td>__________________________________________</td>
      <td class="meta-lbl">Hora Ini / Término:</td>
      <td>_____:_____ / _____:_____</td>
    </tr>
  </table>

  ${segmentosHtml}

  <div class="signatures-block">
    <div class="sig-header">Cierre y Validación Física en Terreno</div>
    <table class="sig-table">
      <tr>
        <td>
          <strong>1. INSPECTOR TÉCNICO GSP</strong>
          <div class="sig-space"></div>
          <div class="sig-line"><strong>Nombre:</strong> ____________________________________</div>
          <div class="sig-line"><strong>RUT:</strong> __________________ <strong>Firma</strong></div>
        </td>
        <td>
          <strong>2. CLIENTE / RECEPTOR EN OBRA</strong>
          <div class="sig-space"></div>
          <div class="sig-line"><strong>Nombre:</strong> ____________________________________</div>
          <div class="sig-line"><strong>Cargo / RUT:</strong> ________________________________</div>
        </td>
      </tr>
    </table>
  </div>

  <div class="doc-footer">
    ${escapeHtml(emisor.nombre)} — Una vez completado y firmado, escanear este documento (1 PDF) y adjuntarlo con hasta 3 fotografías de respaldo en Control de Flota (LG-Storage).
  </div>
</body>
</html>`;
}

async function obtenerTemplate80DesdeBD() {
  try {
    const { rows } = await pool.query(
      `SELECT name_template_srv, codi_template_srv, version, body_seed
       FROM tsrv_templates
       WHERE id_template = 80
       LIMIT 1`
    );
    if (rows.length > 0 && rows[0].body_seed) {
      let body = rows[0].body_seed;
      if (typeof body === 'string') {
        try { body = JSON.parse(body); } catch (_) { body = null; }
      }
      if (body && Array.isArray(body.segmentos) && body.segmentos.length > 0) {
        return body;
      }
    }
  } catch (err) {
    console.warn('[visitaManualPdfService] Fallback a TEMPLATE_80_CANONICAL_SEED:', err.message);
  }
  return cloneJson(TEMPLATE_80_CANONICAL_SEED);
}

async function obtenerPrefillProyecto(idProyecto) {
  if (!idProyecto || Number.isNaN(Number(idProyecto))) {
    return { hasProyecto: false };
  }
  const { rows } = await pool.query(
    `SELECT p.id_proyecto, p.codi_proyecto, p.nombre_proyecto, p.json_field,
            e.razon_social AS cliente_nombre, e.rut_empresa AS cliente_rut
     FROM tpry_proyecto p
     LEFT JOIN tpar_empresas e ON p.id_empresa_cliente = e.id_empresa
     WHERE p.id_proyecto = $1
     LIMIT 1`,
    [Number(idProyecto)]
  );
  if (rows.length === 0) return { hasProyecto: false };
  const prj = rows[0];
  let jf = prj.json_field;
  if (typeof jf === 'string') {
    try { jf = JSON.parse(jf); } catch (_) { jf = {}; }
  }
  const crm = jf?.crm_v1 || {};
  const coords = crm.coordenadas_mapa || {};
  return {
    hasProyecto: true,
    id_proyecto: prj.id_proyecto,
    codi_proyecto: prj.codi_proyecto || `OT-${prj.id_proyecto}`,
    id_empresa_emisora: crm.id_empresa_emisora || jf?.id_empresa_emisora || 9,
    cliente_nombre: prj.cliente_nombre || crm.cliente_nombre || '',
    cliente_rut: prj.cliente_rut || crm.cliente_rut || '',
    obra_nombre: crm.obra_nombre || prj.nombre_proyecto || '',
    obra_direccion: crm.obra_direccion || crm.direccion || '',
    contacto_nombre: crm.contacto_terreno_nombre || crm.contacto_nombre || '',
    contacto_telefono: crm.contacto_terreno_telefono || crm.contacto_telefono || '',
    contacto_email: crm.contacto_terreno_email || crm.contacto_email || '',
    observaciones_visita: crm.comentarios_visita_coordinador || '',
    lat: coords.lat ?? crm.lat ?? '',
    lng: coords.lng ?? crm.lng ?? ''
  };
}

async function generarPlantillaVisitaManualPdf({ id_proyecto = null } = {}) {
  const [templateData, prefill] = await Promise.all([
    obtenerTemplate80DesdeBD(),
    obtenerPrefillProyecto(id_proyecto)
  ]);

  const idEmpresa = prefill?.id_empresa_emisora || 9;
  const htmlContent = buildPlantillaVisitaHtml({ templateData, prefill, idEmpresa });

  const tmpDir = os.tmpdir();
  const uid = uuidv4();
  const tempHtmlPath = path.join(tmpDir, `visita_manual_${uid}.html`);
  const tempPdfPath = path.join(tmpDir, `visita_manual_${uid}.pdf`);

  fs.writeFileSync(tempHtmlPath, htmlContent, 'utf8');

  try {
    await new Promise((resolve, reject) => {
      const flags = '--enable-local-file-access --load-error-handling ignore --load-media-error-handling ignore --page-size A4 --orientation Portrait --margin-top 8mm --margin-bottom 10mm --margin-left 9mm --margin-right 9mm';
      const cmd = process.platform === 'win32'
        ? `wkhtmltopdf ${flags} "${tempHtmlPath}" "${tempPdfPath}"`
        : `xvfb-run --server-args="-screen 0 794x1123x24" wkhtmltopdf ${flags} "${tempHtmlPath}" "${tempPdfPath}"`;

      exec(cmd, (error, _stdout, stderr) => {
        if (error && !fs.existsSync(tempPdfPath)) {
          return reject(new Error(`Error compilando PDF plantilla visita manual: ${error.message} ${stderr || ''}`));
        }
        resolve();
      });
    });

    const pdfBuffer = fs.readFileSync(tempPdfPath);
    return {
      buffer: pdfBuffer,
      filename: prefill?.codi_proyecto
        ? `Formulario_Visita_Tecnica_${String(prefill.codi_proyecto).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`
        : 'Formulario_Visita_Tecnica_Terreno_GSP.pdf'
    };
  } finally {
    try { if (fs.existsSync(tempHtmlPath)) fs.unlinkSync(tempHtmlPath); } catch (_) {}
    try { if (fs.existsSync(tempPdfPath)) fs.unlinkSync(tempPdfPath); } catch (_) {}
  }
}

module.exports = {
  generarPlantillaVisitaManualPdf,
  buildPlantillaVisitaHtml,
  TEMPLATE_80_CANONICAL_SEED
};
