<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { apiRequest, getAuth, signOut } from './auth'

const router = useRouter()
const auth = getAuth()
const history = ref([])
const loading = ref(true)
const error = ref('')
const message = ref('')
const passwordForm = ref({ current: '', next: '', confirm: '' })
const saving = ref(false)
const shortCode = ref('')
const pointageMessage = ref('')
const studentName = computed(() => auth?.record?.name || auth?.record?.email || 'Étudiant')

async function loadHistory() {
  loading.value = true
  error.value = ''
  try {
    const filter = encodeURIComponent(`student = "${auth.record.id}"`)
    const result = await apiRequest(`/api/collections/attendance/records?filter=${filter}&sort=-checkedAt&expand=session&perPage=100`)
    history.value = result.items || []
  } catch (cause) {
    error.value = cause.message
  } finally {
    loading.value = false
  }
}

async function changePassword() {
  error.value = ''
  message.value = ''
  if (passwordForm.value.next.length < 10) {
    error.value = 'Choisis un mot de passe de 10 caractères minimum.'
    return
  }
  if (passwordForm.value.next !== passwordForm.value.confirm) {
    error.value = 'La confirmation ne correspond pas au nouveau mot de passe.'
    return
  }
  saving.value = true
  try {
    await apiRequest(`/api/collections/users/records/${auth.record.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ oldPassword: passwordForm.value.current, password: passwordForm.value.next, passwordConfirm: passwordForm.value.confirm }),
    })
    passwordForm.value = { current: '', next: '', confirm: '' }
    message.value = 'Mot de passe changé.'
  } catch (cause) {
    error.value = cause.message
  } finally {
    saving.value = false
  }
}

async function checkInByCode() {
  pointageMessage.value = ''
  try {
    await apiRequest('/api/presenceqr/check-in', {
      method: 'POST',
      body: JSON.stringify({ shortCode: shortCode.value.trim() }),
    })
    pointageMessage.value = 'Présence enregistrée à l’heure du serveur.'
    shortCode.value = ''
    await loadHistory()
  } catch (cause) {
    pointageMessage.value = cause.message
  }
}

function logout() {
  signOut()
  router.replace({ name: 'login' })
}

function formatDate(value) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

onMounted(loadHistory)
</script>

<template>
  <main class="student-page">
    <header class="student-header"><div><p class="eyebrow">PRÉSENCEQR · ESPACE ÉTUDIANT</p><h1>Bonjour, {{ studentName }}</h1><p>Groupe : {{ auth.record.groupName || 'Non renseigné' }}</p></div><div class="student-actions"><button class="logout-link" @click="logout">Déconnexion</button></div></header>

    <section class="content-card manual-checkin"><div class="card-heading"><div><h2>Pointer avec un code court</h2><p>Saisis le code affiché par ton enseignant si tu ne peux pas scanner le QR.</p></div></div><form class="manual-code-form" @submit.prevent="checkInByCode"><input v-model="shortCode" inputmode="numeric" minlength="6" maxlength="6" pattern="[0-9]{6}" placeholder="000000" required aria-label="Code court de la séance"/><button class="primary-button">Confirmer ma présence</button></form><p v-if="pointageMessage" class="checkin-message" role="status">{{ pointageMessage }}</p></section>

    <section class="content-card student-history"><div class="card-heading"><div><h2>Mon historique de présence</h2><p>Seules tes propres présences sont affichées.</p></div><button class="text-button" @click="loadHistory">Actualiser ↻</button></div>
      <p v-if="loading" class="list-message">Chargement…</p><p v-else-if="error" class="session-error">{{ error }}</p><p v-else-if="!history.length" class="list-message">Aucune présence enregistrée.</p>
      <div v-for="item in history" :key="item.id" class="history-row"><div><strong>{{ item.expand?.session?.moduleName || 'Séance' }}</strong><span>{{ item.expand?.session?.groupName || '' }}</span></div><time>{{ formatDate(item.checkedAt) }}</time></div>
    </section>

    <section class="content-card password-card"><div class="card-heading"><div><h2>Changer mon mot de passe</h2><p>Le nouveau mot de passe doit contenir au moins 10 caractères.</p></div></div>
      <form class="password-form" @submit.prevent="changePassword"><label>Mot de passe actuel<input v-model="passwordForm.current" type="password" autocomplete="current-password" required /></label><label>Nouveau mot de passe<input v-model="passwordForm.next" type="password" autocomplete="new-password" minlength="10" required /></label><label>Confirmer le nouveau mot de passe<input v-model="passwordForm.confirm" type="password" autocomplete="new-password" minlength="10" required /></label><p v-if="error" class="session-error" role="alert">{{ error }}</p><p v-if="message" class="password-success" role="status">{{ message }}</p><button class="primary-button" :disabled="saving">{{ saving ? 'Enregistrement…' : 'Mettre à jour' }}</button></form>
    </section>
  </main>
</template>
