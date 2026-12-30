<script setup>
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { signIn } from './auth'
import ecole from './assets/ecole.webp'
import logo from './assets/ensa-logo.png'

const route = useRoute()
const router = useRouter()
const identity = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function submit() {
  error.value = ''
  loading.value = true
  try {
    const auth = await signIn(identity.value.trim(), password.value)
    const home = { student: '/etudiant', teacher: '/', admin: '/administration' }
    await router.replace(typeof route.query.redirect === 'string' ? route.query.redirect : home[auth.record.role])
  } catch (cause) {
    error.value = cause.message || 'Connexion impossible.'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <main class="login-page">
    <section class="login-card">
      <aside class="login-visual" :style="{ '--photo': `url(${ecole})` }">
        <h2>présence<span>QR</span></h2>
        <p>Un scan suffit pour pointer votre présence.</p>
      </aside>
      <div class="login-form-panel">
        <img class="login-logo" :src="logo" alt="École Nationale des Sciences Appliquées de Safi" />
        <h1>Bienvenue</h1>
        <p class="login-copy">Connecte-toi avec le compte fourni par l’administration de ton établissement.</p>
        <form class="login-form" @submit.prevent="submit">
          <label for="identity">Adresse e-mail</label>
          <input id="identity" v-model="identity" type="email" autocomplete="username" required placeholder="nom@ecole.ma" />
          <label for="password">Mot de passe</label>
          <input id="password" v-model="password" type="password" autocomplete="current-password" required />
          <p v-if="error" class="login-error" role="alert">{{ error }}</p>
          <button class="primary-button login-submit" type="submit" :disabled="loading">{{ loading ? 'Connexion…' : 'Se connecter' }}</button>
        </form>
        <p class="login-foot"><span class="server-dot"></span> Connexion au serveur de l’établissement</p>
      </div>
    </section>
  </main>
</template>
