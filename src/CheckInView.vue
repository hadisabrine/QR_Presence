<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { apiRequest, getAuth } from './auth'

const route = useRoute()
const router = useRouter()
const code = ref(typeof route.query.code === 'string' ? route.query.code : '')
const session = ref(null)
const state = ref('ready')
const message = ref('Vérifie le code affiché par ton enseignant, puis confirme ta présence.')
const studentName = computed(() => getAuth()?.record?.name || 'Étudiant')

async function loadSession() {
  try {
    session.value = await apiRequest(`/api/collections/sessions/records/${route.params.sessionId}`)
  } catch (cause) {
    state.value = 'error'
    message.value = cause.message
  }
}

async function checkIn() {
  state.value = 'saving'
  try {
    await apiRequest('/api/presenceqr/check-in', {
      method: 'POST',
      body: JSON.stringify({ sessionId: route.params.sessionId, shortCode: code.value.trim() }),
    })
    state.value = 'success'
    message.value = 'Ta présence est enregistrée à l’heure du serveur.'
  } catch (cause) {
    state.value = 'error'
    message.value = cause.message
  }
}

function logout() {
  router.replace({ name: 'login', query: { redirect: route.fullPath } })
}

onMounted(loadSession)
</script>

<template>
  <main class="checkin-page">
    <section class="checkin-card">
      <a class="brand login-brand" href="/"> <span class="brand-mark">P<span>·</span></span><span>présence<span class="brand-light">qr</span></span></a>
      <p class="eyebrow">POINTAGE ÉTUDIANT</p>
      <h1>{{ session?.moduleName || 'Présence à la séance' }}</h1>
      <p class="checkin-copy">{{ session?.groupName || 'Chargement du groupe…' }} · {{ studentName }}</p>
      <p :class="['checkin-message', state]" role="status">{{ message }}</p>
      <form v-if="state === 'ready'" class="checkin-form" @submit.prevent="checkIn">
        <label for="session-code">Code court de la séance</label>
        <input id="session-code" v-model="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" minlength="6" required />
        <button class="primary-button" type="submit">{{ state === 'saving' ? 'Enregistrement…' : 'Confirmer ma présence' }}</button>
      </form>
      <button v-if="state === 'error'" class="secondary-button" @click="loadSession">Réessayer</button>
      <button class="logout-link" @click="logout">Changer de compte</button>
    </section>
  </main>
</template>
