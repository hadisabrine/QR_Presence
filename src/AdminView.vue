<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { apiRequest, signOut } from './auth'

const router = useRouter()
const file = ref(null)
const busy = ref(false)
const error = ref('')
const report = ref(null)
const groups = ref([])
const modules = ref([])
const teachers = ref([])
const groupForm = ref({ code: '', name: '' })
const moduleForm = ref({ code: '', name: '', teachers: [] })
const referenceError = ref('')

async function loadReference() {
  try {
    const [groupResult, moduleResult, teacherResult] = await Promise.all([
      apiRequest('/api/collections/groups/records?sort=name&perPage=100'),
      apiRequest('/api/collections/modules/records?sort=name&perPage=100'),
      apiRequest('/api/collections/users/records?filter=role%3D%22teacher%22&sort=name&perPage=200'),
    ])
    groups.value = groupResult.items || []
    modules.value = moduleResult.items || []
    teachers.value = teacherResult.items || []
  } catch (cause) {
    referenceError.value = cause.message
  }
}

async function createGroup() {
  referenceError.value = ''
  try {
    await apiRequest('/api/collections/groups/records', { method: 'POST', body: JSON.stringify(groupForm.value) })
    groupForm.value = { code: '', name: '' }
    await loadReference()
  } catch (cause) { referenceError.value = cause.message }
}

async function createModule() {
  referenceError.value = ''
  try {
    await apiRequest('/api/collections/modules/records', { method: 'POST', body: JSON.stringify(moduleForm.value) })
    moduleForm.value = { code: '', name: '', teachers: [] }
    await loadReference()
  } catch (cause) { referenceError.value = cause.message }
}

function pickFile(event) {
  file.value = event.target.files?.[0] || null
  report.value = null
  error.value = ''
}

async function importCsv() {
  if (!file.value) return
  busy.value = true
  error.value = ''
  report.value = null
  try {
    const csv = await file.value.text()
    report.value = await apiRequest('/api/presenceqr/admin/import-users', {
      method: 'POST',
      body: JSON.stringify({ csv }),
    })
  } catch (cause) {
    error.value = cause.message
  } finally {
    busy.value = false
  }
}

function downloadTemplate() {
  const content = 'name,email,group,role\nExemple étudiant,etudiant@example.local,GI2-G1,student\nEnseignant,prof@example.local,,teacher\n'
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'modele-presenceqr.csv'
  link.click()
  URL.revokeObjectURL(url)
}

function logout() {
  signOut()
  router.replace({ name: 'login' })
}

loadReference()
</script>

<template>
  <main class="admin-page">
    <header class="admin-header">
      <div><p class="eyebrow">PRÉSENCEQR</p><h1>Administration</h1><p>Importe la liste des personnes autorisées à se connecter.</p></div>
      <button class="logout-link" @click="logout">Déconnexion</button>
    </header>

    <section class="content-card import-card">
      <div class="card-heading"><div><h2>Importer des comptes</h2><p>Les étudiants doivent avoir un groupe. Les rôles autorisés sont student, teacher et admin.</p></div></div>
      <div class="import-body">
        <p class="csv-hint">Colonnes CSV : <code>name,email,group,role</code>. Les comptes sont créés localement; aucun e-mail n’est envoyé.</p>
        <div class="import-controls">
          <label class="file-input-label">Choisir un fichier CSV<input type="file" accept=".csv,text/csv" @change="pickFile" /></label>
          <span v-if="file" class="file-name">{{ file.name }}</span>
          <button class="primary-button" :disabled="!file || busy" @click="importCsv">{{ busy ? 'Import en cours…' : 'Importer le fichier' }}</button>
          <button class="text-button" @click="downloadTemplate">Télécharger un modèle</button>
        </div>
        <p v-if="error" class="session-error" role="alert">{{ error }}</p>
      </div>
    </section>

    <section v-if="report" class="content-card report-card">
      <div class="card-heading"><div><h2>Rapport d’import</h2><p>{{ report.created }} compte(s) créé(s) · {{ report.rejected }} ligne(s) refusée(s)</p></div></div>
      <div class="report-table-wrap"><table class="report-table"><thead><tr><th>Ligne</th><th>Adresse e-mail</th><th>Résultat</th><th>Mot de passe initial</th></tr></thead><tbody>
        <tr v-for="item in report.results" :key="item.row" :class="{ rejected: !item.ok }"><td>{{ item.row }}</td><td>{{ item.email || '—' }}</td><td>{{ item.message }}</td><td><code v-if="item.initialPassword">{{ item.initialPassword }}</code><span v-else>—</span></td></tr>
      </tbody></table></div>
      <p class="report-note">Remets les mots de passe initiaux aux personnes concernées puis supprime ou protège ce rapport. Il ne faut pas l’ajouter au dépôt Git.</p>
    </section>

    <section class="reference-grid">
      <section class="content-card reference-card"><div class="card-heading"><div><h2>Groupes</h2><p>Référentiel utilisé pour les séances et les étudiants.</p></div></div>
        <form class="reference-form" @submit.prevent="createGroup"><label>Code<input v-model="groupForm.code" required maxlength="24" placeholder="GI2-G1" /></label><label>Nom<input v-model="groupForm.name" required maxlength="80" placeholder="Génie informatique 2, groupe 1" /></label><button class="primary-button">Ajouter le groupe</button></form>
        <ul class="reference-list"><li v-for="group in groups" :key="group.id"><strong>{{ group.code }}</strong><span>{{ group.name }}</span></li></ul>
      </section>
      <section class="content-card reference-card"><div class="card-heading"><div><h2>Modules et enseignants</h2><p>Un enseignant ne peut ouvrir que les modules qui lui sont rattachés.</p></div></div>
        <form class="reference-form" @submit.prevent="createModule"><label>Code<input v-model="moduleForm.code" required maxlength="24" placeholder="WEB201" /></label><label>Nom<input v-model="moduleForm.name" required maxlength="120" placeholder="Développement web" /></label><fieldset><legend>Enseignants autorisés</legend><label v-for="teacher in teachers" :key="teacher.id" class="teacher-option"><input v-model="moduleForm.teachers" type="checkbox" :value="teacher.id" /> {{ teacher.name || teacher.email }}</label><p v-if="!teachers.length" class="reference-empty">Importe d’abord des comptes teacher dans le CSV.</p></fieldset><button class="primary-button" :disabled="!moduleForm.teachers.length">Ajouter le module</button></form>
        <ul class="reference-list"><li v-for="module in modules" :key="module.id"><strong>{{ module.code }}</strong><span>{{ module.name }}</span></li></ul>
      </section>
    </section>
    <p v-if="referenceError" class="session-error" role="alert">{{ referenceError }}</p>
  </main>
</template>
