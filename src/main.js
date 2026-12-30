import { createApp } from 'vue'
import router from './router'
import App from './App.vue'
import './style.css'
import './auth.css'
import './sessions.css'
import './admin.css'
import './reference.css'
import './student.css'
import './theme.css'
import './redesign.css'

createApp(App).use(router).mount('#app')
