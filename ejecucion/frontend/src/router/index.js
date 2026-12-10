import { createRouter, createWebHistory } from 'vue-router'
import Dashboard from '../views/Dashboard.vue'
import Clientes from '../views/Clientes.vue'
import Torre from '../views/Torre.vue'
import Cruce from '../views/Cruce.vue'
import Acreditacion from '../views/Acreditacion.vue'
import Documentos from '../views/Documentos.vue'
import Login from '../views/Login.vue'
import GestorOportunidades from '../views/CRM/GestorOportunidades.vue'
import Mantenedores from '../views/Mantenedores.vue'
import Enrolamiento from '../views/Enrolamiento.vue'
import BodegasView from '../views/inventario/BodegasView.vue'
import ProductosView from '../views/inventario/ProductosView.vue'
import AlertasQuiebresView from '../views/inventario/AlertasQuiebresView.vue'
import RecepcionMaterialesView from '../views/inventario/RecepcionMaterialesView.vue'
import DespachoConsumoView from '../views/inventario/DespachoConsumoView.vue'
import TraspasosTrasladosView from '../views/inventario/TraspasosTrasladosView.vue'
import ProcesosInventarioView from '../views/inventario/ProcesosInventarioView.vue'
import ExistenciasYBajasView from '../views/inventario/ExistenciasYBajasView.vue'
import MantenimientoView from '../views/MantenimientoView.vue'
import Vista360 from '../views/Vista360.vue'
import InspeccionEquipos from '../views/InspeccionEquipos.vue'
import verSurveyPrint from '../pages/verSurveyPrint.vue'
import FichaEquipoPublica from '../views/FichaEquipoPublica.vue'
import BacklogView from '../views/BacklogView.vue'
import ItsTransicionView from '../views/Operaciones/ItsTransicionView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL || '/'),
  routes: [
    {
      path: '/',
      redirect: '/login'
    },
    {
      path: '/versurveyprint',
      name: 'versurveyprint',
      component: verSurveyPrint,
      meta: { layout: 'print', public: true }
    },
    {
      path: '/dashboard',
      name: 'dashboard',
      component: Dashboard
    },
    {
      path: '/clientes',
      name: 'clientes',
      component: Clientes
    },
    {
      path: '/torre',
      name: 'torre',
      component: Torre
    },
    {
      path: '/cruce',
      name: 'cruce',
      component: Cruce
    },
    {
      path: '/its-transicion',
      name: 'its_transicion',
      component: ItsTransicionView
    },
    {
      path: '/inventario',
      name: 'inventario',
      redirect: '/inventario/bodegas'
    },
    {
      path: '/inventario/bodegas',
      name: 'inventario_bodegas',
      component: BodegasView
    },
    {
      path: '/inventario/productos',
      name: 'inventario_productos',
      component: ProductosView
    },
    {
      path: '/inventario/alertas',
      name: 'inventario_alertas',
      component: AlertasQuiebresView
    },
    {
      path: '/inventario/recepcion',
      name: 'inventario_recepcion',
      component: RecepcionMaterialesView
    },
    {
      path: '/inventario/despacho',
      name: 'inventario_despacho',
      component: DespachoConsumoView
    },
    {
      path: '/inventario/traspasos',
      name: 'inventario_traspasos',
      component: TraspasosTrasladosView
    },
    {
      path: '/inventario/procesos',
      name: 'inventario_procesos',
      component: ProcesosInventarioView
    },
    {
      path: '/inventario/bajas',
      name: 'inventario_bajas',
      component: ExistenciasYBajasView
    },
    {
      path: '/mantenimiento',
      alias: ['/lg-gsp-dev/mantenimiento', '/lg-gsp-qa/mantenimiento', '/lg-gsp-prod/mantenimiento'],
      name: 'mantenimiento',
      component: MantenimientoView
    },
    {
      path: '/radar-flota',
      alias: ['/lg-gsp-dev/radar-flota', '/lg-gsp-qa/radar-flota', '/lg-gsp-prod/radar-flota'],
      name: 'radar_flota',
      component: MantenimientoView,
      meta: { mode: 'radar' }
    },
    {
      path: '/mantenimiento/equipo/:id',
      alias: ['/lg-gsp-dev/mantenimiento/equipo/:id', '/lg-gsp-qa/mantenimiento/equipo/:id', '/lg-gsp-prod/mantenimiento/equipo/:id'],
      name: 'hoja_vida_equipo',
      component: () => import('../views/mantenimiento/HojaVidaEquipoView.vue')
    },
    {
      path: '/crm',
      name: 'crm',
      component: GestorOportunidades
    },
    {
      path: '/poc-distancia',
      name: 'poc_distancia',
      component: () => import('../views/CRM/PocCotizadorDistancia.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/mantenedores',
      name: 'mantenedores',
      component: Mantenedores
    },
    {
      path: '/backlog',
      name: 'backlog',
      component: BacklogView
    },
    {
      path: '/acreditacion',
      name: 'acreditacion',
      component: Acreditacion
    },
    {
      path: '/documentos',
      name: 'documentos',
      component: Documentos
    },
    {
      path: '/documentacion',
      alias: ['/lg-gsp-dev/documentacion', '/lg-gsp-qa/documentacion', '/lg-gsp-prod/documentacion'],
      name: 'documentacion',
      component: () => import('../views/DocumentacionView.vue')
    },
    {
      path: '/vista360',
      name: 'vista360',
      component: Vista360
    },
    {
      path: '/inspecciones',
      name: 'inspecciones',
      component: InspeccionEquipos
    },
    {
      path: '/enrolamiento',
      name: 'enrolamiento',
      component: Enrolamiento,
      meta: { layout: 'auth' }
    },
    {
      path: '/login',
      name: 'login',
      component: Login,
      meta: { layout: 'auth' }
    },
    {
      path: '/equipo/:patente',
      name: 'ficha_equipo',
      component: FichaEquipoPublica,
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-dev/equipo/:patente',
      name: 'ficha_equipo_dev',
      component: FichaEquipoPublica,
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-qa/equipo/:patente',
      name: 'ficha_equipo_qa',
      component: FichaEquipoPublica,
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-prod/equipo/:patente',
      name: 'ficha_equipo_prod',
      component: FichaEquipoPublica,
      meta: { layout: 'public' }
    },
    {
      path: '/asignar-visita/:token(.*)',
      name: 'asignar_visita',
      component: () => import('../views/AsignacionVisita.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-dev/asignar-visita/:token(.*)',
      name: 'asignar_visita_dev',
      component: () => import('../views/AsignacionVisita.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-qa/asignar-visita/:token(.*)',
      name: 'asignar_visita_qa',
      component: () => import('../views/AsignacionVisita.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-prod/asignar-visita/:token(.*)',
      name: 'asignar_visita_prod',
      component: () => import('../views/AsignacionVisita.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/viaje/:token(.*)',
      name: 'viaje_conductor',
      component: () => import('../views/Operaciones/ViajeConductor.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-dev/viaje/:token(.*)',
      name: 'viaje_conductor_dev',
      component: () => import('../views/Operaciones/ViajeConductor.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-qa/viaje/:token(.*)',
      name: 'viaje_conductor_qa',
      component: () => import('../views/Operaciones/ViajeConductor.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-prod/viaje/:token(.*)',
      name: 'viaje_conductor_prod',
      component: () => import('../views/Operaciones/ViajeConductor.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/trabajador/:rut(.*)',
      name: 'ficha_trabajador',
      component: () => import('../views/FichaTrabajadorPublica.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-dev/trabajador/:rut(.*)',
      name: 'ficha_trabajador_dev',
      component: () => import('../views/FichaTrabajadorPublica.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-qa/trabajador/:rut(.*)',
      name: 'ficha_trabajador_qa',
      component: () => import('../views/FichaTrabajadorPublica.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-prod/trabajador/:rut(.*)',
      name: 'ficha_trabajador_prod',
      component: () => import('../views/FichaTrabajadorPublica.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/firmar-contrato',
      name: 'firmar_contrato',
      component: () => import('../views/FirmarContratoView.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-dev/firmar-contrato',
      name: 'firmar_contrato_dev',
      component: () => import('../views/FirmarContratoView.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-qa/firmar-contrato',
      name: 'firmar_contrato_qa',
      component: () => import('../views/FirmarContratoView.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/lg-gsp-prod/firmar-contrato',
      name: 'firmar_contrato_prod_legacy',
      component: () => import('../views/FirmarContratoView.vue'),
      meta: { layout: 'public' }
    },
    {
      path: '/compras-oc',
      alias: ['/inventario/compras', '/lg-gsp-dev/compras-oc', '/lg-gsp-qa/compras-oc', '/lg-gsp-prod/compras-oc'],
      name: 'compras_oc',
      component: () => import('../views/inventario/ComprasOcView.vue')
    },
    {
      path: '/aprobacion-gerencia/:token(.*)',
      name: 'aprobacion_gerencia',
      component: () => import('../views/Operaciones/AprobacionGerenciaView.vue'),
      meta: { public: true, layout: 'public' }
    },
    {
      path: '/lg-gsp-dev/aprobacion-gerencia/:token(.*)',
      name: 'aprobacion_gerencia_dev',
      component: () => import('../views/Operaciones/AprobacionGerenciaView.vue'),
      meta: { public: true, layout: 'public' }
    },
    {
      path: '/lg-gsp-qa/aprobacion-gerencia/:token(.*)',
      name: 'aprobacion_gerencia_qa',
      component: () => import('../views/Operaciones/AprobacionGerenciaView.vue'),
      meta: { public: true, layout: 'public' }
    },
    {
      path: '/lg-gsp-prod/aprobacion-gerencia/:token(.*)',
      name: 'aprobacion_gerencia_prod',
      component: () => import('../views/Operaciones/AprobacionGerenciaView.vue'),
      meta: { public: true, layout: 'public' }
    },
    {
      path: '/lg-gsp-prod/firmar-contrato-alias',
      name: 'firmar_contrato_prod',
      component: () => import('../views/FirmarContratoView.vue'),
      meta: { layout: 'public' }
    }
  ]
})

// Middleware de verificación de sesión
router.beforeEach((to, from, next) => {
  const token = localStorage.getItem('token')
  const userStr = localStorage.getItem('user')
  const user = userStr ? JSON.parse(userStr) : null

  if (to.name === 'login') {
    return next()
  }

  if (!token && to.name !== 'login' && to.name !== 'versurveyprint' && to.name !== 'its_transicion' && !to.meta?.public && to.meta?.layout !== 'public' && to.meta?.layout !== 'empty' && to.meta?.layout !== 'print') {
    return next({ name: 'login', query: { redirect: to.fullPath } })
  }

  // Regla de Arquitectura FES: Si flag_proc_enrol está activo, exige completar el enrolamiento
  const isEnrolPending = user && (user.flag_proc_enrol === true || user.flag_proc_enrol === 't' || user.flag_proc_enrol === 1)
  if (isEnrolPending && to.name !== 'enrolamiento' && !to.meta?.public && to.meta?.layout !== 'public' && to.meta?.layout !== 'empty') {
    return next({ name: 'enrolamiento' })
  }

  // Regla RBAC GSP (SPEC-106): Aislamiento de rutas y redirección al Home operativo
  if (token && user && !to.meta?.public && to.meta?.layout !== 'public' && to.meta?.layout !== 'print') {
    const roles = Array.isArray(user.roles)
      ? user.roles.map(r => String(r?.name || r?.codi_rol || r?.name_rol || r || '').trim().toUpperCase()).filter(r => r && r !== 'USR-CONSENT')
      : []

    if (roles.length > 0 && !roles.includes('ADMIN')) {
      if (to.name === 'mantenedores' || to.name === 'backlog') {
        return next({ name: 'documentacion' })
      }

      const isOnlyTaller = roles.every(r => r.startsWith('GSP_TALLER_'))
      const isOnlyBodega = roles.every(r => r === 'GSP_BODEGA' || r.startsWith('GSP_BODEGA_'))
      const isOnlyPrev = roles.every(r => r === 'GSP_PREV')
      const isOnlyEjec = roles.every(r => r === 'GSP_EJEC')

      if (isOnlyTaller && ['dashboard', 'torre', 'crm', 'clientes', 'its_transicion', 'acreditacion'].includes(to.name)) {
        return next({ name: 'mantenimiento' })
      }
      if (isOnlyBodega && ['dashboard', 'torre', 'crm', 'clientes', 'its_transicion', 'acreditacion'].includes(to.name)) {
        return next({ name: 'inventario_bodegas' })
      }
      if (isOnlyPrev && ['dashboard', 'clientes', 'its_transicion', 'compras_oc'].includes(to.name)) {
        return next({ name: 'acreditacion' })
      }
      if (isOnlyEjec && to.name !== 'documentacion') {
        return next({ name: 'documentacion' })
      }
    }
  }

  next()
})

export default router
