// Recharge la page dès qu'un fichier JavaScript manque (onglet ouvert pendant un déploiement), y compris hors
// navigation. Pas `emitRouteChunkError: 'automatic-immediate'` : Nuxt recharge alors aussi à chaque nouveau build
// détecté, et un message en cours de saisie dans le formulaire de contact est perdu.
export default defineNuxtPlugin((nuxtApp) => {
  const router = useRouter()
  // Pendant une navigation, recharger la page demandée plutôt que celle qu'on quitte
  let target: string | undefined
  addRouteMiddleware((to) => {
    target = to.fullPath
  })
  nuxtApp.hook('app:chunkError', () => {
    reloadNuxtApp({ path: target ?? router.currentRoute.value.fullPath, persistState: true })
  })
})
