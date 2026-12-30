const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8090'
const STORAGE_KEY = 'presenceqr-auth'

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

export function getAuth() {
  return currentAuth
}

export function getRole() {
  return currentAuth?.record?.role || null
}

export function signOut() {
  currentAuth = null
  localStorage.removeItem(STORAGE_KEY)
}

export async function signIn(identity, password) {
  let response
  try {
    response = await fetch(`${API_URL}/api/collections/users/auth-with-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identity, password }),
    })
  } catch {
    throw new Error('Le serveur local ne répond pas. Vérifie qu’il est démarré.')
  }

  if (!response.ok) {
    if (response.status === 400 || response.status === 401) {
      throw new Error('Identifiant ou mot de passe incorrect.')
    }
    throw new Error('Connexion impossible. Réessaie dans un instant.')
  }

  const auth = await response.json()
  if (!['student', 'teacher', 'admin'].includes(auth.record?.role)) {
    throw new Error('Ce compte ne possède pas de rôle autorisé.')
  }

  currentAuth = auth
  localStorage.setItem(STORAGE_KEY, JSON.stringify(auth))
  return auth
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
