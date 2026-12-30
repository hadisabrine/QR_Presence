<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { getAuth, signOut } from './auth'

const router = useRouter()
const role = computed(() => getAuth()?.record?.role || '')
const title = computed(() => ({ student: 'Espace étudiant', admin: 'Administration' })[role.value] || 'PrésenceQR')

function logout() {
  signOut()
  router.replace({ name: 'login' })
}
</script>

<template>
  <main class="role-home">
    <div class="role-panel">
      <div class="brand-mark">P<span>·</span></div>
      <p class="eyebrow">PRÉSENCEQR</p>
      <h1>{{ title }}</h1>
      <p>La connexion est active. Les fonctionnalités de cet espace arrivent dans les prochaines étapes.</p>
      <button class="secondary-button" @click="logout">Se déconnecter</button>
    </div>
  </main>
</template>
