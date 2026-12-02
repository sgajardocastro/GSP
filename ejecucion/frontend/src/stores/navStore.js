import { reactive } from 'vue'

const initialCollapsed = typeof window !== 'undefined' && localStorage.getItem('gsp_sidebar_collapsed') === 'true'

export const navStore = reactive({
  activeTab: 'planificacion', // 'planificacion' | 'dashboard'
  isCollapsed: initialCollapsed,
  activeEmpresa: 0, // 0 = Todas las empresas por defecto
  setActiveTab(tab) {
    this.activeTab = tab
  },
  toggleSidebar() {
    this.isCollapsed = !this.isCollapsed
    if (typeof window !== 'undefined') {
      localStorage.setItem('gsp_sidebar_collapsed', String(this.isCollapsed))
    }
  },
  setActiveEmpresa(id) {
    this.activeEmpresa = Number(id)
  }
})

