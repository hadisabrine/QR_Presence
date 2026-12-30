<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { getAuth } from './auth'
import AppShell from './AppShell.vue'

const router = useRouter()
const accountName = computed(() => getAuth()?.record?.name || 'enseignant')
const dateLabel = computed(() => new Intl.DateTimeFormat('fr-FR', {
  weekday: 'long', day: 'numeric', month: 'long',
}).format(new Date()))
</script>

<template>
  <AppShell section="Tableau de bord">
    <div class="dashboard-page">
      <section class="welcome-hero">
        <div class="welcome-copy">
          <p class="eyebrow">{{ dateLabel }}</p>
          <h1>Bienvenue sur PrésenceQR <span aria-hidden="true">👋</span></h1>
          <p>Bonjour {{ accountName }}. Gérez vos séances et suivez les présences de vos groupes avec le pointage QR.</p>
          <button class="primary-button" @click="router.push('/seances')"><span>＋</span> Créer une séance</button>
        </div>
        <div class="hero-decoration" aria-hidden="true"><span class="hero-ring"></span><span class="hero-qr">▦</span><span class="hero-orbit"></span></div>
      </section>

      <section class="stats-grid dashboard-stats" aria-label="Résumé">
        <article class="stat-card">
          <div class="stat-top"><span>SÉANCES</span><span class="stat-icon stat-blue">▦</span></div>
          <div class="stat-value">À suivre</div><div class="stat-foot">Consultez votre liste de séances</div>
        </article>
        <article class="stat-card">
          <div class="stat-top"><span>PRÉSENCES</span><span class="stat-icon stat-orange">◉</span></div>
          <div class="stat-value">En direct</div><div class="stat-foot">Pointage sécurisé par code QR</div>
        </article>
        <article class="stat-card">
          <div class="stat-top"><span>VOS GROUPES</span><span class="stat-icon stat-green">♙</span></div>
          <div class="stat-value">Mes cours</div><div class="stat-foot">Modules rattachés à votre compte</div>
        </article>
      </section>

      <section class="content-card dashboard-next-card">
        <div class="card-heading"><div><h2>Commencer une séance</h2><p>Ouvrez une séance pour afficher le QR code et suivre les arrivées.</p></div><span class="card-heading-icon">↗</span></div>
        <div class="dashboard-action-row">
          <div class="action-symbol">▦</div>
          <div><strong>Votre espace enseignant est prêt</strong><p>Choisissez un module, un groupe et les horaires dans la page Séances.</p></div>
          <button class="secondary-button" @click="router.push('/seances')">Voir les séances <span>→</span></button>
        </div>
      </section>
      <p class="dashboard-note">PrésenceQR <span>·</span> Les présences sont enregistrées sur le serveur configuré par l’établissement.</p>
    </div>
  </AppShell>
</template>
