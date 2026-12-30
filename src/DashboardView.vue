<script setup>
import QRCode from 'qrcode'
import { computed, onMounted, ref } from 'vue'
import { apiRequest, getAuth } from './auth'
import AppShell from './AppShell.vue'
import ecole from './assets/ecole.webp'

const publicUrl = import.meta.env.VITE_PUBLIC_URL || window.location.origin
const accountName = computed(() => getAuth()?.record?.name || 'enseignant')
const sessions = ref([])
const attendance = ref([])
const qr = ref('')
const error = ref('')
const loading = ref(true)

const today = computed(() => sessions.value.filter((s) => new Date(s.startsAt).toDateString() === new Date().toDateString()).length)
const groupCount = computed(() => new Set(sessions.value.map((s) => s.groupName)).size)
const onTime = computed(() => attendance.value.length ? Math.round(100 * attendance.value.filter((a) => a.status !== 'late').length / attendance.value.length) : null)
const openSession = computed(() => sessions.value.find((s) => s.status === 'open'))
const upcoming = computed(() => sessions.value.filter((s) => s.status === 'planned' && new Date(s.endsAt) > new Date()).reverse().slice(0, 4))
const week = computed(() => Array.from({ length: 7 }, (_, i) => {
  const day = new Date()
  day.setDate(day.getDate() - 6 + i)
  return {
    label: day.toLocaleDateString('fr-FR', { weekday: 'short' }),
    count: attendance.value.filter((a) => new Date(a.checkedAt).toDateString() === day.toDateString()).length,
  }
}))
const max = computed(() => Math.max(4, ...week.value.map((d) => d.count)))
const points = computed(() => week.value.map((d, i) => ({ x: 30 + i * 90, y: 150 - (d.count / max.value) * 130, ...d })))
const line = computed(() => points.value.map((p) => `${p.x},${p.y}`).join(' '))
const date = (v) => new Date(v).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

async function all(path) {
  const items = []
  for (let page = 1; ; page++) {
    const result = await apiRequest(`${path}&perPage=200&page=${page}`)
    items.push(...result.items)
    if (page >= result.totalPages) return items
  }
}

onMounted(async () => {
  try {
    ;[sessions.value, attendance.value] = await Promise.all([
      all('/api/collections/sessions/records?sort=-startsAt'),
      all('/api/collections/attendance/records?sort=-checkedAt&expand=student,session'),
    ])
    const s = openSession.value
    if (s) qr.value = await QRCode.toDataURL(`${publicUrl}/pointer/${s.id}?code=${s.shortCode}`, { width: 300, margin: 2, errorCorrectionLevel: 'H' })
  } catch (cause) {
    error.value = cause.message
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <AppShell section="Tableau de bord">
    <div class="dash">
      <section class="banner" :style="{ '--photo': `url(${ecole})` }">
        <h1>Bienvenue sur PrésenceQR</h1>
        <p>Bonjour {{ accountName }}. Gérez vos séances et suivez les présences grâce aux QR codes.</p>
      </section>
      <p v-if="error" class="login-error" role="alert">{{ error }}</p>

      <section class="kpis" aria-label="Résumé">
        <article class="panel"><i>▦</i><div><span>Séances aujourd’hui</span><b>{{ loading || error ? '…' : today }}</b></div></article>
        <article class="panel"><i class="o">✓</i><div><span>Présences totales</span><b>{{ loading || error ? '…' : attendance.length }}</b></div></article>
        <article class="panel"><i>♙</i><div><span>Groupes suivis</span><b>{{ loading || error ? '…' : groupCount }}</b></div></article>
        <article class="panel"><i class="g">◷</i><div><span>Arrivées à l’heure</span><b>{{ onTime === null ? '—' : onTime + ' %' }}</b></div></article>
      </section>

      <section class="row">
        <article class="panel">
          <h2>Présences des 7 derniers jours</h2>
          <svg viewBox="0 0 600 180" role="img" :aria-label="week.map((d) => `${d.label} : ${d.count}`).join(', ')">
            <polygon class="area" :points="`30,150 ${line} 570,150`" />
            <polyline class="curve" :points="line" />
            <g v-for="p in points" :key="p.x"><circle :cx="p.x" :cy="p.y" r="4" /><text :x="p.x" :y="p.y - 10">{{ p.count }}</text><text :x="p.x" y="172">{{ p.label }}</text></g>
          </svg>
        </article>
        <article class="qr-panel">
          <img v-if="qr" :src="qr" alt="QR code de la séance ouverte" />
          <div>
            <h2>{{ openSession ? openSession.moduleName : 'Aucune séance ouverte' }}</h2>
            <p>{{ openSession ? `${openSession.groupName}, code ${openSession.shortCode}` : 'Ouvrez une séance pour afficher son QR code.' }}</p>
            <RouterLink to="/seances">Gérer les séances</RouterLink>
          </div>
        </article>
      </section>

      <section class="row">
        <article class="panel">
          <h2>Activité récente</h2>
          <ul><li v-for="a in attendance.slice(0, 4)" :key="a.id"><span>{{ a.expand?.student?.name || 'Un étudiant' }} a pointé ({{ a.expand?.session?.moduleName }})</span><small>{{ date(a.checkedAt) }}</small></li></ul>
          <p v-if="!loading && !attendance.length">Les pointages apparaîtront ici.</p>
        </article>
        <article class="panel">
          <h2>Prochaines séances</h2>
          <ul><li v-for="s in upcoming" :key="s.id"><span>{{ s.moduleName }}, {{ s.groupName }}</span><small>{{ date(s.startsAt) }}</small></li></ul>
          <p v-if="!loading && !upcoming.length">Aucune séance à venir.</p>
        </article>
      </section>
    </div>
  </AppShell>
</template>
