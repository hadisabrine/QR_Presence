import PocketBase from 'pocketbase'

// Use the current app origin so PocketBase requests go through Vite's /api
// proxy locally and through the same proxy when the app is opened by tunnel.
const API_URL = import.meta.env.VITE_API_URL || window.location.origin
const STORAGE_KEY = 'presenceqr-auth'
const pb = new PocketBase(API_URL)

function readStoredAuth() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (!value?.token || !value?.record) return null
    return value
  } catch {
    return null
  }
}

let currentAuth = readStoredAuth()
if (currentAuth) pb.authStore.save(currentAuth.token, currentAuth.record)

export function getAuth() {
  return currentAuth
}

export function getRole() {
  return currentAuth?.record?.role || null
}

export function signOut() {
  currentAuth = null
  localStorage.removeItem(STORAGE_KEY)
  pb.authStore.clear()
}

export async function signIn(identity, password) {
  try {
    const auth = await pb.collection('users').authWithPassword(identity, password)
    if (!['student', 'teacher', 'admin'].includes(auth.record?.role)) {
      pb.authStore.clear()
      throw new Error('Ce compte ne possède pas de rôle autorisé.')
    }
    currentAuth = auth
    localStorage.setItem(STORAGE_KEY, JSON.stringify(auth))
    return auth
  } catch (cause) {
    if (cause.message === 'Ce compte ne possède pas de rôle autorisé.') throw cause
    if (!cause.status) throw new Error('Le serveur local ne répond pas. Vérifie qu’il est démarré.')
    if (cause.status === 400 || cause.status === 401) throw new Error('Identifiant ou mot de passe incorrect.')
    throw new Error('Connexion impossible. Réessaie dans un instant.')
  }
}

export function isAuthenticated() {
  return Boolean(currentAuth?.token && currentAuth?.record?.id)
}

export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers || {})
  if (currentAuth?.token) headers.set('Authorization', currentAuth.token)
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json')

  let response
  try {
    response = await fetch(`${API_URL}${path}`, { ...options, headers })
  } catch {
    throw new Error('Le serveur local ne répond pas.')
  }
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const firstMessage = Object.values(payload.data || {}).find((item) => item?.message)?.message
    throw new Error(firstMessage || payload.message || 'La requête a échoué.')
  }
  return payload
}

export function getApiUrl() {
  return API_URL
}

export function getPocketBaseClient() {
  return pb
}
