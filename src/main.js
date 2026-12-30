import { createApp } from 'vue'
import router from './router'
import App from './App.vue'
import './style.css'
import './auth.css'
import './sessions.css'
import './admin.css'

createApp(App).use(router).mount('#app')
