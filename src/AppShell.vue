<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getAuth, signOut } from './auth'
import Icon from './Icon.vue'

defineProps({ section: { type: String, default: '' } })

const route = useRoute()
const router = useRouter()
const role = computed(() => getAuth()?.record?.role || '')
const accountName = computed(() => getAuth()?.record?.name || getAuth()?.record?.email || 'Compte')
const initials = computed(() => accountName.value.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase())
const roleLabel = computed(() => ({ admin: 'Administrateur', teacher: 'Enseignant', student: 'Étudiant' })[role.value] || 'Utilisateur')
const navigation = computed(() => {
  if (role.value === 'teacher') return [
    { label: 'Tableau de bord', path: '/', icon: 'home' },
    { label: 'Séances', path: '/seances', icon: 'calendar' },
  ]
  if (role.value === 'admin') return [
    { label: 'Administration', path: '/administration', icon: 'home' },
  ]
  return [
    { label: 'Mon espace', path: '/etudiant', icon: 'users' },
  ]
})

function logout() {
  signOut()
  router.replace({ name: 'login' })
}
</script>

<template>
  <div class="app-shell">
    <aside class="app-sidebar">
      <RouterLink class="app-brand" to="/" aria-label="PrésenceQR accueil">
        <span class="app-logo-qr"><Icon name="qr" /></span>
        <span class="app-brand-name">présence<span>QR</span></span>
      </RouterLink>
      <p class="app-sidebar-label">ESPACE {{ roleLabel.toUpperCase() }}</p>
      <nav class="app-nav" aria-label="Navigation principale">
        <RouterLink v-for="item in navigation" :key="item.path" :to="item.path" :class="['app-nav-link', { active: route.path === item.path }]">
          <span class="app-nav-icon" aria-hidden="true"><Icon :name="item.icon" /></span>
          <span>{{ item.label }}</span>
        </RouterLink>
      </nav>
      <div class="app-sidebar-spacer"></div>
      <div class="app-sidebar-profile">
        <span class="app-avatar">{{ initials }}</span>
        <div class="app-user-meta"><strong>{{ accountName }}</strong><small>{{ roleLabel }}</small></div>
        <button class="app-logout" type="button" aria-label="Déconnexion" title="Déconnexion" @click="logout"><Icon name="logout" /></button>
      </div>
    </aside>

    <div class="app-main">
      <header class="app-topbar">
        <div class="app-breadcrumb"><span>PRÉSENCEQR</span><i>/</i>{{ section }}</div>
        <div class="app-topbar-actions">
          <span class="app-server-state"><i></i>Serveur local</span>
          <span class="app-top-avatar">{{ initials }}</span>
        </div>
      </header>
      <main class="app-content"><slot /></main>
    </div>
  </div>
</template>
