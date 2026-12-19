import { boot } from '@boot/index'
import { createApp } from 'vue'
import './style.css'
import App from './App.vue'

const app = createApp(App)
boot(app)
app.mount('#app')
