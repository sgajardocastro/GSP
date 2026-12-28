import { createRouter, createWebHashHistory } from 'vue-router'
import useProfileStore from '@/store/profile.js'
import { verificarEsAdminOComercial } from '@/composables/usePermisosCotizador'
import { obtenerPermisosUsuarioV2 } from '@/composables/usePermisosV2'

// TRANSAMAC_REMOVE_CONEXION_20260428: rutas CNX/vehiculos desactivadas temporalmente.
// Para volver atras, reponer las rutas marcadas en el bloque comentado al final de este archivo.
const DISABLED_CNX_PATHS = new Set(['/asignaciones', '/reclamos', '/vehiculos', '/equipamiento'])

const isPwaV2Mode = () => {
  if (process.env.VUE_APP_PWA_V2 === 'true') return true
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/pwa-gsp-dev-v2')) return true
  return false
}

const routes = [
  /*{
    path: '/',
    component: () => import('@/layouts/default/Default.vue'),
    children: [
      {
        path: '',
        name: 'Home',
        // route level code-splitting
        // this generates a separate chunk (about.[hash].js) for this route
        // which is lazy-loaded when the route is visited.
        component: () => import('@/views/Home.vue'),
      },
    ],
    meta: {
      requireAuth: true
    }
  },*/
  {
    path: '/',
    name: 'Home',
    component: () => import('@/views/Login.vue')
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/views/Login.vue')
  },
  {
    path: '/inspeccion',
    name: 'inspeccion',
    component: () => import('@/views/Inspeccion.vue'),
    meta: {
      requireAuth: true
    }
  },
  {
    path: '/checklist/:idInspeccion',
    name: 'checklist',
    component: () => import('@/views/Checklist.vue'),
    meta: {
      requireAuth: true
    }
  },
  {
    path: '/surveys',
    name: 'surveys',
    component: () => import('@/views/Surveys.vue'),
    meta: {
      templateFilter: 'exclude153',
      requireAuth: true
    }
  },
  {
    path: '/firmas',
    name: 'firmas',
    component: () => import('@/views/FirmaElectronica.vue'),
    meta: {
      requireAuth: true
    }
  },
  {
    path: '/proyectosProduccion',
    name: 'ProyectosProduccion',
    component: () => import('@/views/ProyectosProduccion.vue'),
    meta: {
      requireAuth: true
    }
  },
  {
    path: '/parteProduccionDiaria',
    name: 'Parte Produccion Diaria',
    component: () => import('@/views/ParteProduccionDiaria.vue'),
    meta: {
      requireAuth: true
    }
  },
  {
    path: '/reportDiario',
    name: 'ReportDiarioIzaje',
    component: () => import('@/views/ReportDiarioIzaje.vue'),
    meta: {
      requireAuth: true
    }
  },
  {
    path: '/viaje/:token',
    name: 'ViajeConductor',
    component: () => import('@/views/ViajeConductor.vue')
  },
  {
    path: '/cotizador-express',
    name: 'CotizadorExpress',
    component: () => import('@/views/CotizadorExpress.vue'),
    meta: {
      requireAuth: true,
      requireAdminOrCom: true
    }
  },
  {
    path: '/taller',
    name: 'TallerMantenimiento',
    component: () => import('@/views/taller/TallerHomeView.vue'),
    meta: {
      requireAuth: true
    }
  },
  {
    path: '/taller/ot/:id',
    name: 'TallerOtDetalle',
    component: () => import('@/views/taller/TallerOtDetalleView.vue'),
    meta: {
      requireAuth: true
    }
  },
  {
    path: '/bodega',
    name: 'BodegaScanner',
    component: () => import('@/views/inventario/BodegaScannerView.vue'),
    meta: {
      requireAuth: true
    }
  },

  {
    path: '/v2/login',
    name: 'LoginV2',
    component: () => import('@/views/v2/LoginV2.vue'),
    meta: {
      requireAuth: false,
      hideChromeV2: true
    }
  },
  {
    path: '/v2/servicios',
    name: 'MisServiciosV2',
    component: () => import('@/views/v2/MisServiciosV2.vue'),
    meta: {
      requireAuth: true
    }
  },
  {
    path: '/v2/ot/:id',
    name: 'DetalleOtV2',
    component: () => import('@/views/v2/DetalleOtV2.vue'),
    meta: {
      requireAuth: true,
      hideBottomNavV2: true
    }
  },
  {
    path: '/v2/ot/:id/viaje/inicio',
    name: 'InicioViajeV2',
    component: () => import('@/views/v2/InicioViajeV2.vue'),
    meta: {
      requireAuth: true,
      hideBottomNavV2: true
    }
  },
  {
    path: '/v2/ot/:id/viaje/termino',
    name: 'TerminoViajeV2',
    component: () => import('@/views/v2/TerminoViajeV2.vue'),
    meta: {
      requireAuth: true,
      hideBottomNavV2: true
    }
  },
  {
    path: '/v2/ot/:id/combustible',
    name: 'CargaCombustibleV2',
    component: () => import('@/views/v2/CargaCombustibleV2.vue'),
    meta: {
      requireAuth: true,
      hideBottomNavV2: true
    }
  },
  {
    path: '/v2/ot/:id/report',
    name: 'ReportDiarioV2',
    component: () => import('@/views/v2/ReportDiarioV2.vue'),
    meta: {
      requireAuth: true,
      hideBottomNavV2: true
    }
  },
  {
    path: '/v2/ot/:id/ast',
    name: 'AstV2',
    component: () => import('@/views/v2/AstV2.vue'),
    meta: {
      requireAuth: true,
      hideBottomNavV2: true
    }
  },
  {
    path: '/v2/ot/:id/plan-izaje',
    name: 'PlanIzajeV2',
    component: () => import('@/views/v2/PlanIzajeV2.vue'),
    meta: {
      requireAuth: true,
      hideBottomNavV2: true
    }
  },
  {
    path: '/v2/ot/:id/visita-terreno',
    name: 'VisitaTerrenoV2',
    component: () => import('@/views/v2/VisitaTerrenoV2.vue'),
    meta: {
      requireAuth: true,
      hideBottomNavV2: true
    }
  },
  {
    path: '/v2/ot/:id/acta/:modo',
    name: 'ActaEntregaRetiroV2',
    component: () => import('@/views/v2/ActaEntregaRetiroV2.vue'),
    meta: {
      requireAuth: true,
      hideBottomNavV2: true
    }
  },
  {
    path: '/v2/pendientes',
    name: 'PendientesV2',
    component: () => import('@/views/v2/PendientesV2.vue'),
    meta: {
      requireAuth: true
    }
  },
  {
    path: '/v2/patio',
    name: 'PatioV2',
    component: () => import('@/views/v2/PatioV2.vue'),
    meta: {
      requireAuth: true,
      requirePatioV2: true
    }
  },
  {
    path: '/v2/cotizador',
    name: 'CotizadorExpressV2',
    component: () => import('@/views/v2/CotizadorExpressV2.vue'),
    meta: {
      requireAuth: true,
      requireCotizadorV2: true
    }
  },
  {
    path: '/v2/taller',
    name: 'TallerHomeV2',
    component: () => import('@/views/v2/TallerHomeV2.vue'),
    meta: {
      requireAuth: true,
      requireTallerV2: true
    }
  },
  {
    path: '/v2/taller/ot/:id',
    name: 'TallerOtDetalleV2',
    component: () => import('@/views/v2/TallerOtDetalleV2.vue'),
    meta: {
      requireAuth: true,
      requireTallerV2: true,
      hideBottomNavV2: true
    }
  },
  {
    path: '/v2/bodega',
    name: 'BodegaV2',
    component: () => import('@/views/v2/BodegaV2.vue'),
    meta: {
      requireAuth: true,
      requireBodegaV2: true
    }
  },
  {
    path: '/logout',
    name: 'logout',
    component: () => import('@/views/Logout.vue'),
    meta: {
      requireAuth: true
    }
  }
]

const router = createRouter({
  history: createWebHashHistory(process.env.BASE_URL),
  routes,
})

router.beforeEach((to, from, next) => {
  if (typeof window !== 'undefined' && window.location.hash && window.location.hash.includes('id_token=')) {
    try {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
      const idToken = hashParams.get('id_token')
      if (idToken) sessionStorage.setItem('gsp_google_id_token', idToken)
    } catch (_) { /* ignore */ }
  } else if (typeof window !== 'undefined' && window.location.hash && window.location.hash.includes('access_token=')) {
    try {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
      const accessToken = hashParams.get('access_token')
      if (accessToken) sessionStorage.setItem('gsp_google_access_token', accessToken)
    } catch (_) { /* ignore */ }
  } else if (typeof window !== 'undefined' && window.location.hash && window.location.hash.includes('error=')) {
    try {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
      const oauthErr = hashParams.get('error_description') || hashParams.get('error')
      if (oauthErr) sessionStorage.setItem('gsp_google_oauth_error', oauthErr)
    } catch (_) { /* ignore */ }
  }
  //console.log(to)
  //console.log(from)
  //console.log(next)
  var auth = false
  const profileStore = useProfileStore();
  if(localStorage.getItem('perfil') != null){
    if(JSON.parse(localStorage.getItem('perfil')).auth){
      profileStore.auth = true;
      auth = JSON.parse(localStorage.getItem('perfil')).auth
    }
  }
  const needAuth = to.meta.requireAuth
  //var auth = profileStore.auth;

  if (DISABLED_CNX_PATHS.has(to.path)) {
    next({ path: '/surveys' })
    return
  }

  if (isPwaV2Mode()) {
    // Redirigir rutas legacy V1 de Bodega, Taller y Cotizador hacia sus nuevas vistas Stitch Light V2
    if (to.path === '/bodega' || to.path.startsWith('/bodega/')) {
      next({ path: auth ? '/v2/bodega' : '/v2/login' })
      return
    }
    if (to.path === '/taller') {
      next({ path: auth ? '/v2/taller' : '/v2/login' })
      return
    }
    if (to.path.startsWith('/taller/ot/')) {
      next({ path: auth ? `/v2${to.path}` : '/v2/login' })
      return
    }
    if (to.path === '/cotizador-express') {
      next({ path: auth ? '/v2/cotizador' : '/v2/login' })
      return
    }

    if (to.path === '/logout') {
      try {
        localStorage.removeItem('token')
        sessionStorage.removeItem('token')
        localStorage.removeItem('perfil')
        localStorage.removeItem('rolesIds')
        localStorage.removeItem('rolesNames')
        localStorage.removeItem('isLogin')
        localStorage.removeItem('userDetail')
      } catch (_) { /* ignore */ }
      profileStore.auth = false
      next({ path: '/v2/login' })
      return
    }

    const isV1Escape =
      to.path === '/surveys' ||
      to.path.startsWith('/surveys/') ||
      to.path === '/reportDiario' ||
      to.path.startsWith('/reportDiario/') ||
      to.path === '/inspeccion' ||
      to.path.startsWith('/inspeccion/') ||
      to.path === '/checklist' ||
      to.path.startsWith('/checklist/') ||
      to.path === '/firmas' ||
      to.path.startsWith('/firmas/') ||
      to.path === '/proyectosProduccion' ||
      to.path === '/parteProduccionDiaria' ||
      to.path.startsWith('/viaje/')

    if (isV1Escape) {
      next({ path: auth ? '/v2/servicios' : '/v2/login' })
      return
    }

    if (to.path === '/' || to.path === '/login') {
      next(auth ? (to.query.redirect || '/v2/servicios') : { path: '/v2/login', query: to.query })
      return
    }

    if (to.path === '/v2/login' && auth) {
      next(to.query.redirect || '/v2/servicios')
      return
    }

    if (needAuth && !auth) {
      next({ path: '/v2/login', query: { redirect: to.fullPath } })
      return
    }

    // Guardias RBAC estrictas por ámbito en PWA V2
    if (auth) {
      const perms = obtenerPermisosUsuarioV2()
      if (to.meta.requirePatioV2 && !perms.puedePatio) {
        next({ path: '/v2/servicios' })
        return
      }
      if (to.meta.requireCotizadorV2 && !perms.puedeCotizador) {
        next({ path: '/v2/servicios' })
        return
      }
      if (to.meta.requireTallerV2 && !perms.puedeTaller) {
        next({ path: '/v2/servicios' })
        return
      }
      if (to.meta.requireBodegaV2 && !perms.puedeBodega) {
        next({ path: '/v2/servicios' })
        return
      }
    }
  } else {
    if (needAuth && !auth) {
      next({ path: '/login', query: { redirect: to.fullPath } })
      return
    }
  }

  // Protección exclusiva: Solo Admin o Comercial pueden entrar al Cotizador Express
  if (to.meta.requireAdminOrCom) {
    const esAdminCom = verificarEsAdminOComercial()
    if (!esAdminCom) {
      next({ path: '/surveys' })
      return
    }
  }

  if ((to.path === '/' || to.path === '/login') && auth) {
    const defaultHome = isPwaV2Mode() ? '/v2/servicios' : '/surveys'
    const target = to.query.redirect || defaultHome
    next(target)
  } else {
    next()
  }
})

export default router

/*
TRANSAMAC_REMOVE_CONEXION_20260428: rutas removidas de la app visible.
Para restaurar CNX/vehiculos, mover estos objetos de vuelta al arreglo routes:

{
  path: '/asignaciones',
  name: 'asignaciones',
  component: () => import('@/views/Asignaciones.vue')
},
{
  path: '/reclamos',
  name: 'reclamos',
  component: () => import('@/views/Surveys.vue'),
  meta: {
    templateFilter: 'only153'
  }
},
{
  path: '/vehiculos',
  name: 'EquiposMoviles',
  component: () => import('@/views/EquiposMoviles.vue')
},
{
  path: '/equipamiento',
  name: 'Equipamiento',
  component: () => import('@/views/EquipamientoView.vue')
}
*/
