// Mermaid prend `select` dans le paquet `d3`, déclaré sans effet de bord : sans cet import, le build écarte
// d3-transition et l'info-bulle des diagrammes plante (« t.transition is not a function »).
import 'd3-transition'
import mermaid from 'mermaid'

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.provide('mermaid', () => mermaid)
})
