-- REQ-1269: Parametrización de datos bancarios multiempresa en tpar_empresas.json_field (Opción A, sin DDL)
-- Uso: ejecutar con search_path configurado al esquema objetivo (ej. SET search_path TO sch_leangsp, public;)
-- Fuente oficial: Alfonso Porperello (02-Dic-2026)
-- Idempotente: aplica merge jsonb preservando claves existentes como puntos_contacto.

BEGIN;

-- 7: Sociedad Bestmaq Ltda.
UPDATE tpar_empresas
SET json_field = (
  COALESCE(json_field::jsonb, '{}'::jsonb) ||
  jsonb_build_object(
    'datos_bancarios',
    jsonb_build_object(
      'email_comprobante_cc', 'gerencia@arriendosanpablo.cl',
      'cuentas', jsonb_build_array(
        jsonb_build_object(
          'orden', 1,
          'tipo_cuenta', 'CUENTA CORRIENTE',
          'numero_cuenta', '3640004895',
          'banco', 'SCOTIABANK',
          'rut', '76.209.534-3',
          'titular', 'SOCIEDAD BESTMAQ LTDA.'
        ),
        jsonb_build_object(
          'orden', 2,
          'tipo_cuenta', 'CUENTA CORRIENTE',
          'numero_cuenta', '92182053',
          'banco', 'SANTANDER',
          'rut', '76.209.534-3',
          'titular', 'SOCIEDAD BESTMAQ LTDA.'
        )
      )
    )
  )
)::json
WHERE id_empresa = 7;

-- 8: Transp, Arriendos Integrados Logísticos del Sur Ltda.
UPDATE tpar_empresas
SET json_field = (
  COALESCE(json_field::jsonb, '{}'::jsonb) ||
  jsonb_build_object(
    'datos_bancarios',
    jsonb_build_object(
      'email_comprobante_cc', 'gerencia@arriendosanpablo.cl',
      'cuentas', jsonb_build_array(
        jsonb_build_object(
          'orden', 1,
          'tipo_cuenta', 'CUENTA CORRIENTE',
          'numero_cuenta', '3640004887',
          'banco', 'SCOTIABANK',
          'rut', '76.218.576-8',
          'titular', 'TRANSP, ARRIENDOS INTEGRADOS LOGÍSTICOS DEL SUR LTDA.'
        ),
        jsonb_build_object(
          'orden', 2,
          'tipo_cuenta', 'CUENTA CORRIENTE',
          'numero_cuenta', '92180883',
          'banco', 'SANTANDER',
          'rut', '76.218.576-8',
          'titular', 'TRANSP, ARRIENDOS INTEGRADOS LOGÍSTICOS DEL SUR LTDA.'
        )
      )
    )
  )
)::json
WHERE id_empresa = 8;

-- 9: Arriendos San Pablo EIRL (mantiene cuentas actuales)
UPDATE tpar_empresas
SET json_field = (
  COALESCE(json_field::jsonb, '{}'::jsonb) ||
  jsonb_build_object(
    'datos_bancarios',
    jsonb_build_object(
      'email_comprobante_cc', 'gerencia@arriendosanpablo.cl',
      'cuentas', jsonb_build_array(
        jsonb_build_object(
          'orden', 1,
          'tipo_cuenta', 'CUENTA CORRIENTE',
          'numero_cuenta', '3640004917',
          'banco', 'SCOTIABANK',
          'rut', '52.004.162-1',
          'titular', 'ARRIENDO SAN PABLO EIRL'
        ),
        jsonb_build_object(
          'orden', 2,
          'tipo_cuenta', 'CUENTA CORRIENTE',
          'numero_cuenta', '92158136',
          'banco', 'SANTANDER',
          'rut', '52.004.162-1',
          'titular', 'ARRIENDO SAN PABLO EIRL'
        )
      )
    )
  )
)::json
WHERE id_empresa = 9;

-- 11: Arriendo Royal Rental Ltda. (1 sola cuenta)
UPDATE tpar_empresas
SET json_field = (
  COALESCE(json_field::jsonb, '{}'::jsonb) ||
  jsonb_build_object(
    'datos_bancarios',
    jsonb_build_object(
      'email_comprobante_cc', 'gerencia@arriendosanpablo.cl',
      'cuentas', jsonb_build_array(
        jsonb_build_object(
          'orden', 1,
          'tipo_cuenta', 'CUENTA CORRIENTE',
          'numero_cuenta', '230812135',
          'banco', 'ITAU',
          'rut', '78.254.535-3',
          'titular', 'ARRIENDO ROYAL RENTAL LTDA.'
        )
      )
    )
  )
)::json
WHERE id_empresa = 11;

COMMIT;
