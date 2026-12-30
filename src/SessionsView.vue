<script setup>
import QRCode from 'qrcode'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { apiRequest, getApiUrl, getAuth } from './auth'

const router = useRouter()
const publicUrl = import.meta.env.VITE_PUBLIC_URL || window.location.origin
const sessions = ref([])
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const selected = ref(null)
const qrImage = ref('')
const form = ref({ moduleName: '', groupName: '', startsAt: '', endsAt: '' })

async function loadSessions() {
  loading.value = true
  error.value = ''
  try {
    const result = await apiRequest('/api/collections/sessions/records?sort=-startsAt&perPage=50')
    sessions.value = result.items || []
  } catch (cause) {
    error.value = cause.message
  } finally {
    loading.value = false
  }
}

function makeCode() {
  return String(Math.floor(100000 + Math.random() * 900000))
}

async function createSession() {
  saving.value = true
  error.value = ''
  try {
    await apiRequest('/api/collections/sessions/records', {
      method: 'POST',
      body: JSON.stringify({
        ...form.value,
        teacher: getAuth().record.id,
        status: 'planned',
        shortCode: makeCode(),
        startsAt: new Date(form.value.startsAt).toISOString(),
        endsAt: new Date(form.value.endsAt).toISOString(),
      }),
    })
    form.value = { moduleName: '', groupName: '', startsAt: '', endsAt: '' }
    await loadSessions()
  } catch (cause) {
    error.value = cause.message
  } finally {
    saving.value = false
  }
}

async function openSession(session) {
  error.value = ''
  try {
    const updated = await apiRequest(`/api/collections/sessions/records/${session.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'open' }),
    })
    selected.value = updated
    const checkInUrl = `${publicUrl}/pointer/${updated.id}?code=${updated.shortCode}`
    qrImage.value = await QRCode.toDataURL(checkInUrl, { width: 300, margin: 2, errorCorrectionLevel: 'H' })
    await loadSessions()
  } catch (cause) {
    error.value = cause.message
  }
}

function formatDate(value) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

onMounted(loadSessions)
</script>

<template>
  <main class="sessions-page">
    <header class="sessions-header">
      <button class="back-link" @click="router.push('/')">← Tableau de bord</button>
      <p class="eyebrow">ESPACE ENSEIGNANT</p>
      <h1>Séances</h1>
      <p class="sessions-copy">Crée une séance puis ouvre le pointage pour afficher le QR code.</p>
    </header>

    <p v-if="error" class="session-error" role="alert">{{ error }}</p>
    <div class="sessions-grid">
      <section class="content-card create-card">
        <div class="card-heading"><div><h2>Créer une séance</h2><p>Choisis le module, le groupe et les horaires.</p></div></div>
        <form class="session-form" @submit.prevent="createSession">
          <label>Module<input v-model="form.moduleName" required maxlength="120" placeholder="Ex. Développement web" /></label>
          <label>Groupe<input v-model="form.groupName" required maxlength="80" placeholder="Ex. GI2-G1" /></label>
          <label>Début<input v-model="form.startsAt" type="datetime-local" required /></label>
          <label>Fin<input v-model="form.endsAt" type="datetime-local" required /></label>
          <button class="primary-button" :disabled="saving">{{ saving ? 'Création…' : 'Créer la séance' }}</button>
        </form>
      </section>

      <section class="content-card session-list-card">
        <div class="card-heading"><div><h2>Sessions enregistrées</h2><p>Les séances sont stockées sur le serveur local.</p></div><button class="text-button" @click="loadSessions">Actualiser ↻</button></div>
        <p v-if="loading" class="list-message">Chargement des séances…</p>
        <p v-else-if="!sessions.length" class="list-message">Aucune séance pour le moment.</p>
        <article v-for="session in sessions" :key="session.id" class="session-row">
          <div><strong>{{ session.moduleName }}</strong><span>{{ session.groupName }} · {{ formatDate(session.startsAt) }}</span><small>Code : {{ session.shortCode }} · {{ session.status === 'open' ? 'Ouverte' : session.status === 'closed' ? 'Clôturée' : 'À venir' }}</small></div>
          <button v-if="session.status !== 'open'" class="secondary-button" @click="openSession(session)">Ouvrir</button>
          <button v-else class="secondary-button" @click="openSession(session)">Afficher QR</button>
        </article>
      </section>
    </div>

    <section v-if="selected" class="qr-panel">
      <div><p class="eyebrow">POINTAGE OUVERT</p><h2>{{ selected.moduleName }} · {{ selected.groupName }}</h2><p>Scanne le QR code ou saisis le code court <strong>{{ selected.shortCode }}</strong> sur l’écran de pointage.</p><img :src="qrImage" alt="QR code de pointage de la séance" /></div>
      <button class="text-button" @click="selected = null">Fermer</button>
    </section>
    <small class="api-note">API configurée : {{ getApiUrl() }}</small>
  </main>
</template>
