import { createRouter, createWebHistory } from 'vue-router'
import DashboardView from './DashboardView.vue'
import LoginView from './LoginView.vue'
import { getRole, isAuthenticated } from './auth'
import SessionsView from './SessionsView.vue'
import AdminView from './AdminView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/connexion', name: 'login', component: LoginView },
    { path: '/', name: 'dashboard', component: DashboardView, meta: { roles: ['teacher'] } },
    { path: '/etudiant', name: 'student', component: () => import('./StudentHomeView.vue'), meta: { roles: ['student'] } },
    { path: '/pointer/:sessionId', name: 'check-in', component: () => import('./CheckInView.vue'), meta: { roles: ['student'] } },
    { path: '/seances', name: 'sessions', component: SessionsView, meta: { roles: ['teacher'] } },
    { path: '/administration', name: 'admin', component: AdminView, meta: { roles: ['admin'] } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach((to) => {
  if (to.name === 'login') return isAuthenticated() ? '/' : true
  if (!isAuthenticated()) return { name: 'login', query: { redirect: to.fullPath } }

  const allowedRoles = to.meta.roles
  if (allowedRoles && !allowedRoles.includes(getRole())) {
    const destinations = { student: '/etudiant', teacher: '/', admin: '/administration' }
    return destinations[getRole()] || { name: 'login' }
  }
  return true
})

export default router
