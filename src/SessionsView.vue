<script setup>
import QRCode from 'qrcode'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { apiRequest, getApiUrl, getAuth, getPocketBaseClient } from './auth'

const router = useRouter()
const publicUrl = import.meta.env.VITE_PUBLIC_URL || window.location.origin
const sessions = ref([])
const loading = ref(true)
const saving = ref(false)
const error = ref('')
const selected = ref(null)
const qrImage = ref('')
const roster = ref([])
const rosterSession = ref(null)
const liveStatus = ref('Connexion au direct…')
let unsubscribeAttendance = null
const modules = ref([])
const groups = ref([])
const riskItems = ref([])
const riskSession = ref(null)
const riskThreshold = ref(0.4)
const riskError = ref('')
const riskLoading = ref(false)
const form = ref({ module: '', group: '', startsAt: '', endsAt: '', graceMinutes: 5, lateAfterMinutes: 10 })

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

async function loadReference() {
  try {
    const [moduleResult, groupResult] = await Promise.all([
      apiRequest('/api/collections/modules/records?sort=name&perPage=100'),
      apiRequest('/api/collections/groups/records?sort=name&perPage=100'),
    ])
    modules.value = moduleResult.items || []
    groups.value = groupResult.items || []
  } catch (cause) {
    error.value = cause.message
  }
}

async function loadRisk(session) {
  riskLoading.value = true
  riskError.value = ''
  riskSession.value = session
  try {
    const [inputs, modelResponse] = await Promise.all([
      apiRequest(`/api/presenceqr/sessions/${session.id}/risk-inputs`),
      fetch('/risk-model.json'),
    ])
    if (!modelResponse.ok) throw new Error('Le modèle local est indisponible.')
    const model = await modelResponse.json()
    riskItems.value = (inputs.students || []).map((student) => {
      let z = model.weights[0]
      model.features.forEach((key, index) => { z += model.weights[index + 1] * ((student[key] - model.mean[index]) / model.scale[index]) })
      const score = 1 / (1 + Math.exp(-z))
      return { ...student, score }
    }).sort((a, b) => b.score - a.score)
    riskThreshold.value = model.threshold
  } catch (cause) {
    riskError.value = cause.message || 'La suggestion est indisponible.'
    riskItems.value = []
  } finally {
    riskLoading.value = false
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
        module: form.value.module,
        group: form.value.group,
        moduleName: modules.value.find((item) => item.id === form.value.module)?.name || '',
        groupName: groups.value.find((item) => item.id === form.value.group)?.name || '',
        graceMinutes: Number(form.value.graceMinutes),
        lateAfterMinutes: Number(form.value.lateAfterMinutes),
        teacher: getAuth().record.id,
        status: 'planned',
        shortCode: makeCode(),
        startsAt: new Date(form.value.startsAt).toISOString(),
        endsAt: new Date(form.value.endsAt).toISOString(),
      }),
    })
    form.value = { module: '', group: '', startsAt: '', endsAt: '', graceMinutes: 5, lateAfterMinutes: 10 }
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
    await loadRoster(updated.id)
    await subscribeToAttendance(updated.id)
    await loadSessions()
  } catch (cause) {
    error.value = cause.message
  }
}

async function subscribeToAttendance(sessionId) {
  if (unsubscribeAttendance) await unsubscribeAttendance()
  const pb = getPocketBaseClient()
  try {
    unsubscribeAttendance = await pb.collection('attendance').subscribe('*', () => {
      liveStatus.value = 'Liste mise à jour en direct'
      loadRoster(sessionId)
    }, { filter: pb.filter('session = {:sessionId}', { sessionId }) })
    liveStatus.value = 'Suivi en direct actif'
  } catch {
    liveStatus.value = 'Direct indisponible · utilise Actualiser'
  }
}

async function loadRoster(sessionId = selected.value?.id) {
  if (!sessionId) return
  try {
    const result = await apiRequest(`/api/presenceqr/sessions/${sessionId}/roster`)
    rosterSession.value = result.session
    roster.value = result.students || []
  } catch (cause) {
    error.value = cause.message
  }
}

async function closeSession() {
  if (!selected.value) return
  try {
    await apiRequest(`/api/collections/sessions/records/${selected.value.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'closed' }),
    })
    selected.value = null
    if (unsubscribeAttendance) {
      await unsubscribeAttendance()
      unsubscribeAttendance = null
    }
    await loadSessions()
  } catch (cause) {
    error.value = cause.message
  }
}

async function exportPdf() {
  if (!rosterSession.value) return
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  const session = rosterSession.value
  const presentCount = roster.value.filter((student) => student.checkedAt).length
  pdf.setFont('helvetica', 'bold')
  pdf.setFontSize(17)
  pdf.text('Feuille de presence', 18, 20)
  pdf.setFont('helvetica', 'normal')
  pdf.setFontSize(10)
  pdf.text(`Module : ${session.moduleName}`, 18, 30)
  pdf.text(`Groupe : ${session.groupName}`, 18, 36)
  pdf.text(`Seance : ${formatDate(session.startsAt)}`, 18, 42)
  pdf.text(`Effectif : ${roster.value.length} | Presents : ${presentCount} | Absents : ${roster.value.length - presentCount}`, 18, 48)
  pdf.setFont('helvetica', 'bold')
  pdf.text('Etudiant', 18, 60)
  pdf.text('Statut', 125, 60)
  pdf.text('Heure', 155, 60)
  pdf.setFont('helvetica', 'normal')
  let y = 68
  for (const student of roster.value) {
    if (y > 275) { pdf.addPage(); y = 20 }
    pdf.text(String(student.name || student.email).slice(0, 50), 18, y)
    pdf.text(student.checkedAt ? (student.status === 'late' ? 'En retard' : 'Present') : 'Absent', 125, y)
    if (student.checkedAt) pdf.text(new Date(student.checkedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }), 155, y)
    y += 7
  }
  pdf.save(`presence-${session.groupName}-${session.id}.pdf`)
}

function formatDate(value) {
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

onMounted(async () => {
  await Promise.all([loadSessions(), loadReference()])
})
onBeforeUnmount(() => {
  if (unsubscribeAttendance) unsubscribeAttendance()
})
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
          <label>Module<select v-model="form.module" required><option disabled value="">Choisir un module</option><option v-for="module in modules" :key="module.id" :value="module.id">{{ module.code }} · {{ module.name }}</option></select></label>
          <label>Groupe<select v-model="form.group" required><option disabled value="">Choisir un groupe</option><option v-for="group in groups" :key="group.id" :value="group.id">{{ group.code }} · {{ group.name }}</option></select></label>
          <label>Début<input v-model="form.startsAt" type="datetime-local" required /></label>
          <label>Fin<input v-model="form.endsAt" type="datetime-local" required /></label>
          <label>Délai de grâce après la fin (minutes)<input v-model.number="form.graceMinutes" type="number" min="0" max="60" required /></label>
          <label>Seuil de retard après le début (minutes)<input v-model.number="form.lateAfterMinutes" type="number" min="0" max="180" required /></label>
          <button class="primary-button" :disabled="saving">{{ saving ? 'Création…' : 'Créer la séance' }}</button>
        </form>
      </section>

      <section class="content-card session-list-card">
        <div class="card-heading"><div><h2>Sessions enregistrées</h2><p>Les séances sont stockées sur le serveur local.</p></div><button class="text-button" @click="loadSessions">Actualiser ↻</button></div>
        <p v-if="loading" class="list-message">Chargement des séances…</p>
        <p v-else-if="!sessions.length" class="list-message">Aucune séance pour le moment.</p>
        <article v-for="session in sessions" :key="session.id" class="session-row">
          <div><strong>{{ session.moduleName }}</strong><span>{{ session.groupName }} · {{ formatDate(session.startsAt) }}</span><small>Code : {{ session.shortCode }} · {{ session.status === 'open' ? 'Ouverte' : session.status === 'closed' ? 'Clôturée' : 'À venir' }}</small></div>
          <button v-if="session.status === 'planned'" class="secondary-button" @click="openSession(session)">Ouvrir</button>
          <button v-else-if="session.status === 'open'" class="secondary-button" @click="openSession(session)">Afficher QR</button>
          <small v-else class="closed-label">Clôturée</small>
          <button v-if="session.status === 'planned'" class="text-button risk-button" @click="loadRisk(session)">Suggestion IA</button>
        </article>
      </section>
    </div>

    <section v-if="riskSession" class="content-card risk-panel"><div class="card-heading"><div><h2>À surveiller · {{ riskSession.moduleName }} · {{ riskSession.groupName }}</h2><p>Suggestion locale issue de données synthétiques. L’enseignant décide seul de la suite.</p></div><button class="text-button" @click="riskSession = null">Fermer</button></div>
      <div class="risk-body"><label class="risk-slider">Seuil d’alerte <strong>{{ Math.round(riskThreshold * 100) }} %</strong><input v-model.number="riskThreshold" type="range" min="0.1" max="0.9" step="0.05" /><span>{{ riskItems.filter((item) => item.score >= riskThreshold).length }} étudiant(s) au-dessus du seuil</span></label>
        <p class="risk-warning">Ce score n’est pas une prédiction fiable pour de vraies promotions. Ne l’utilise jamais pour noter ou sanctionner. Le modèle et ses limites sont décrits dans ai/reports/model-card.md.</p>
        <p v-if="riskLoading" class="list-message">Calcul local en cours…</p><p v-else-if="riskError" class="session-error" role="alert">{{ riskError }}</p><p v-else-if="!riskItems.length" class="list-message">Aucun étudiant trouvé dans le groupe.</p>
        <div v-for="student in riskItems.filter((item) => item.score >= riskThreshold)" :key="student.id" class="risk-row"><span>{{ student.name }}</span><strong>{{ Math.round(student.score * 100) }} %</strong><small>{{ student.historySessions }} séance(s) dans l’historique</small></div>
      </div>
    </section>

    <section v-if="selected" class="qr-panel">
      <div class="qr-content"><div><p class="eyebrow">POINTAGE OUVERT</p><h2>{{ selected.moduleName }} · {{ selected.groupName }}</h2><p>Scanne le QR code ou saisis le code court <strong>{{ selected.shortCode }}</strong> sur l’écran de pointage.</p><img :src="qrImage" alt="QR code de pointage de la séance" /></div>
        <section class="roster"><div class="roster-heading"><h3>Feuille de présence</h3><button class="secondary-button" @click="loadRoster()">Actualiser</button></div><p class="live-status"><span class="server-dot"></span>{{ liveStatus }}</p><p class="roster-count">{{ roster.filter((student) => student.checkedAt).length }} présents sur {{ roster.length }}</p><div v-for="student in roster" :key="student.id" class="roster-row"><span>{{ student.name || student.email }}</span><small>{{ student.checkedAt ? `${student.status === 'late' ? 'En retard' : 'Présent'} · ${new Date(student.checkedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : 'Absent' }}</small></div><button class="primary-button export-button" @click="exportPdf">Exporter en PDF</button></section>
      </div>
      <div class="qr-actions"><button class="text-button" @click="selected = null">Fermer</button><button class="text-button danger-link" @click="closeSession">Clôturer la séance</button></div>
    </section>
    <small class="api-note">API configurée : {{ getApiUrl() }}</small>
  </main>
</template>
