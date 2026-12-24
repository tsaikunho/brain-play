import { createApp } from 'vue'
import { createPinia } from 'pinia'
import 'bootstrap/dist/css/bootstrap.min.css'
import './assets/styles/main.scss'
import './assets/styles/game.scss'
import App from './App.vue'

createApp(App).use(createPinia()).mount('#app')
