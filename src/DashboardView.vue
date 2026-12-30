<script setup>
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getAuth, signOut } from './auth'

const router = useRouter()
const accountName = computed(() => getAuth()?.record?.name || getAuth()?.record?.email || 'Enseignant')
function selectTab(tab) {
  activeTab.value = tab
  if (tab === 'Séances') router.push('/seances')
}
function logout() {
  signOut()
  router.replace({ name: 'login' })
}
const activeTab = ref('Aperçu')
const tabs = ['Aperçu', 'Séances', 'Présences']
const dateLabel = computed(() => new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long', day: 'numeric', month: 'long',
}).format(new Date()))
</script>

<template>
  <div class="layout">
    <aside class="sidebar">
      <a class="brand" href="#" aria-label="PrésenceQR, accueil">
        <span class="brand-mark">P<span>·</span></span>
        <span>présence<span class="brand-light">qr</span></span>
      </a>

      <div class="workspace-label">ESPACE ENSEIGNANT</div>
      <nav class="navigation" aria-label="Navigation principale">
        <button v-for="tab in tabs" :key="tab" :class="['nav-item', { selected: activeTab === tab }]" @click="selectTab(tab)">
          <span class="nav-icon" aria-hidden="true">{{ tab === 'Aperçu' ? '◫' : tab === 'Séances' ? '▦' : '◉' }}</span>
          {{ tab }}
        </button>
      </nav>

      <div class="sidebar-bottom">
        <span class="server-dot"></span>
        <div><strong>Serveur de l’école</strong><small>Réseau local</small></div>
      </div>
    </aside>

    <main class="main-content">
      <header class="topbar">
        <div class="breadcrumb">Espace enseignant <span>/</span> {{ activeTab }}</div>
        <button class="profile-button" aria-label="Profil de l’enseignant">
          <span class="avatar">EN</span>
          <span class="profile-name">{{ accountName }}</span>
          <span class="chevron">⌄</span>
        </button>
        <button class="logout-link" @click="logout">Déconnexion</button>
      </header>

      <section class="page-heading">
        <div>
          <p class="eyebrow">{{ dateLabel }}</p>
          <h1>Bonjour, enseignant <span>↗</span></h1>
          <p class="subtitle">Retrouvez vos séances et suivez les présences de vos groupes.</p>
        </div>
        <button class="primary-button" @click="router.push('/seances')">
          <span>＋</span> Nouvelle séance
        </button>
      </section>

      <section class="notice" aria-label="État du projet">
        <span class="notice-icon">✳</span>
        <div><strong>Votre espace est prêt.</strong><span>La connexion sécurisée et les séances seront ajoutées dans les prochaines étapes.</span></div>
        <span class="notice-step">ÉTAPE 1 / 5</span>
      </section>

      <section class="stats-grid" aria-label="Indicateurs">
        <article class="stat-card">
          <div class="stat-top"><span>SÉANCES AUJOURD’HUI</span><span class="stat-icon lavender">▦</span></div>
          <div class="stat-value">—</div><div class="stat-foot">Aucune donnée chargée</div>
        </article>
        <article class="stat-card">
          <div class="stat-top"><span>PRÉSENCES</span><span class="stat-icon green">◉</span></div>
          <div class="stat-value">—</div><div class="stat-foot">En attente de connexion</div>
        </article>
        <article class="stat-card">
          <div class="stat-top"><span>GROUPES SUIVIS</span><span class="stat-icon peach">⌂</span></div>
          <div class="stat-value">—</div><div class="stat-foot">Référentiel à configurer</div>
        </article>
      </section>

      <section class="content-card">
        <div class="card-heading">
          <div><h2>Vos prochaines séances</h2><p>Les séances apparaîtront ici une fois créées.</p></div>
          <button class="text-button" disabled>Voir tout <span>→</span></button>
        </div>
        <div class="empty-state">
          <div class="empty-art"><span>▦</span><i>✳</i></div>
          <h3>Tout commence ici</h3>
          <p>Créez une séance pour afficher un QR code et enregistrer les présences de votre groupe.</p>
          <button class="secondary-button" @click="router.push('/seances')">＋ Créer une séance</button>
        </div>
      </section>

      <footer>PrésenceQR <span>·</span> Prototype local — aucune donnée réelle n’est encore enregistrée.</footer>
    </main>
  </div>
</template>
