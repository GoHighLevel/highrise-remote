import { createRemoteApp } from '@gohighlevel/highrise-remote/vue'
import App from './App.vue'
import GalleryPage from './pages/GalleryPage.vue'
import IntakePage from './pages/IntakePage.vue'
import KitchenSinkPage from './pages/KitchenSinkPage.vue'
import LimitsPage from './pages/LimitsPage.vue'
import TodayPage from './pages/TodayPage.vue'
import TokensPage from './pages/TokensPage.vue'
import ViolationPage from './pages/ViolationPage.vue'

createRemoteApp(App, {
  routes: [
    { path: '/', component: IntakePage },
    { path: '/today', component: TodayPage },
    // Scenario routes for the integration suite: they break the rules on purpose.
    { path: '/scenarios/violation', component: ViolationPage },
    { path: '/scenarios/limits', component: LimitsPage },
    // Every contract tag once, plus the ui services.
    { path: '/scenarios/kitchen-sink', component: KitchenSinkPage },
    // How an LLM-written page uses each tag, for visual checks.
    { path: '/scenarios/gallery', component: GalleryPage },
    // Layout tokens (contract 1.2), every token once.
    { path: '/scenarios/tokens', component: TokensPage },
  ],
})
