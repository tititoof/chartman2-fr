import type { NuxtPage } from "nuxt/schema"

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: {
    enabled: process.env.DEBUG
  },
  app: {
    head: {
      meta: [
        // viewport, description, og:title/description/url : générés page par page par @nuxtjs/seo
        { property: 'og:image', content: '/img/logo.png' },
      ],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap' },
      ],
      noscript: [
        // <noscript>JavaScript is required</noscript>
        { children: 'JavaScript is required' },
      ],
    },
    pageTransition: { name: 'page', mode: 'out-in' },
    layoutTransition: { name: 'layout', mode: 'out-in' },
  },
  css: ['~/assets/css/tokens.css'],
  modules: [
    'vuetify-nuxt-module',
    '@vueuse/nuxt',
    'dayjs-nuxt',
    '@pinia/nuxt',
    // '@pinia-plugin-persistedstate/nuxt',
    'pinia-plugin-persistedstate/nuxt',
    '@unocss/nuxt',
    '@nuxtjs/i18n',
    '@nuxtjs/seo',
    '@nuxt/test-utils/module',
    '@nuxtjs/color-mode',
    '@nuxt/content',
    '@nuxt/eslint',
    'nuxt3-aos',
    '@dargmuesli/nuxt-cookie-control',
    'nuxt-resend',
    // Staging et prod (DSN fourni au build) ; rien en local sans DSN
    !!process.env.SENTRY_DSN && '@sentry/nuxt/module',
  ],
  vuetify: {
    moduleOptions: {
      /* module specific options */
    },
    vuetifyOptions: './vuetify.config.ts'
  },
  site: {
    url: process.env.APP_URL,
    name: 'chartman2-fr.ovh',
    description: 'Christophe Hartmann, développeur Ruby on Rails / Nuxt et DevOps : applications maintenables, CI/CD, Docker et infrastructure auto-hébergée. Articles et retours d\'expérience.',
    defaultLocale: 'fr', // not needed if you have @nuxtjs/i18n installed
    image: '/img/logo.png',
  },
  content: {
    watch: {
      enabled: true,
    },
    build: {
      markdown: {
        toc: {
          // Les articles commencent leurs sections en h4 (####) : jusqu'à 3, le
          // sommaire restait vide et ne s'affichait jamais
          depth: 5,
        },
        highlight: {
          theme: {
            // Default theme (same as single string)
            default: 'material-theme-darker',
            // Theme used if `html.dark`
            dark: 'github-dark',
            // Theme used if `html.sepia`
            sepia: 'monokai',
          },
          langs: [
            'c',
            'cpp',
            'ruby',
            'shell',
            'yaml',
            'json',
            'js',
            'ts',
            'html',
            'css',
            'vue',
            'php',
            'python'
          ],
        },
      },
    },
  },
  // En-têtes de sécurité (alertes ZAP baseline du stage DAST). frame-ancestors
  // est ignoré en Report-Only, d'où X-Frame-Options. HSTS sans includeSubDomains :
  // tous les sous-domaines de chartman2-fr.ovh ne sont pas forcément en HTTPS.
  routeRules: {
    // Lien tronqué des CV PDF déjà envoyés
    '/blog/article/0-pourquoi-heberger-soi-meme-souverain': {
      redirect: { to: '/blog/article/0-pourquoi-heberger-soi-meme-souverainete-numerique-self-hosted', statusCode: 301 },
    },
    // Aperçu de lien cassé du post LinkedIn sur la démo CI/CD
    '/blog/article/chartman2-fr.ovh': {
      redirect: { to: '/blog/article/14-docker-demo-cicd', statusCode: 301 },
    },
    '/**': {
      headers: {
        'Strict-Transport-Security': 'max-age=31536000',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
        'Cross-Origin-Opener-Policy': 'same-origin',
        // Report-Only d'abord : les violations s'affichent dans la console du
        // navigateur sans rien bloquer. À durcir (nonces au lieu de
        // 'unsafe-inline') puis passer en Content-Security-Policy.
        'Content-Security-Policy-Report-Only': [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline'",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' data: https://fonts.gstatic.com",
          "img-src 'self' data: https:",
          "connect-src 'self' https://api.github.com https://*.chartman2-fr.ovh",
          "frame-ancestors 'none'",
          "base-uri 'self'",
          "form-action 'self'",
          "object-src 'none'",
        ].join('; '),
      },
    },
  },
  runtimeConfig: {
    public: {
      appUrl: process.env.APP_URL,
      appDomain: process.env.APP_DOMAIN,
      apiBaseUrl: process.env.API_BASE_URL,
      railsApiBase: process.env.API_BASE_URL || 'http://localhost:3001/api/v1',
      appName: process.env.APP_NAME,
      environment: process.env.APP_ENVIRONMENT,
      appVersion: process.env.APP_VERSION,
      sentryDsn: process.env.SENTRY_DSN,
    },
  },
  sourcemap: { client: 'hidden' },
  vite: { // @see https://github.com/nuxt/nuxt/issues/27558
    server: {
      hmr: {
        protocol: 'wss',
        clientPort: 443,
        path: 'hmr/',
      },
      allowedHosts: [process.env.APP_URL, process.env.APP_WS_URL, process.env.API_BASE_URL],
    },
  },
  hooks: { // @see https://github.com/nuxt/nuxt/issues/27558
    'vite:extendConfig': (config) => {
      if (typeof config.server === 'object' && typeof config.server.hmr === 'object') {
        config.server.hmr.protocol = 'wss'
        config.server.hmr.clientPort = 443
        config.server.hmr.path = 'hmr/'
      }
    },
    'pages:extend'(pages) {
      const pagesToRemove: NuxtPage[] = []
      pages.forEach((page) => {
        if (page.path.includes('component')) pagesToRemove.push(page)
      })
  
      pagesToRemove.forEach((page: NuxtPage) => {
        pages.splice(pages.indexOf(page), 1)
      })
    }
  },
  cookieControl: {
    colors: {
      barBackground: 'rgb(var(--v-theme-surface))',
      barTextColor: 'rgb(var(--v-theme-on-background))',
      barButtonBackground: 'rgb(var(--v-theme-primary))',
      barButtonColor: 'rgb(var(--v-theme-on-primary))',
      barButtonHoverBackground: 'rgb(var(--v-theme-secondary))',
      barButtonHoverColor: 'rgb(var(--v-theme-on-secondary))',
      checkboxActiveBackground: 'rgb(var(--v-theme-primary))',
      checkboxActiveCircleBackground: 'rgb(var(--v-theme-on-primary))',
      checkboxInactiveBackground: 'rgb(var(--v-theme-muted))',
      controlButtonBackground: 'rgb(var(--v-theme-surface))',
      controlButtonHoverBackground: 'rgb(var(--v-theme-primary))',
      controlButtonIconColor: 'rgb(var(--v-theme-on-background))',
      controlButtonIconHoverColor: 'rgb(var(--v-theme-on-primary))',
      focusRingColor: 'rgb(var(--v-theme-secondary))',
      modalBackground: 'rgb(var(--v-theme-surface))',
      modalButtonBackground: 'rgb(var(--v-theme-primary))',
      modalButtonColor: 'rgb(var(--v-theme-on-primary))',
      modalButtonHoverBackground: 'rgb(var(--v-theme-secondary))',
      modalButtonHoverColor: 'rgb(var(--v-theme-on-secondary))',
      modalTextColor: 'rgb(var(--v-theme-on-background))',
      modalUnsavedColor: 'rgb(var(--v-theme-on-background))',
    },
    cookies: {
      necessary: [
        {
          id: 'theme',
          name: 'Cookies par défaut',
          description: 'Préférence du thème (clair / sombre).',
        },
      ],
      optional: [
        {
          id: 'auth',
          name: 'Session',
          description: 'Maintien de la connexion à l’espace membre (uniquement si vous vous connectez).',
          targetCookieIds: ['token', 'refresh_token'],
        },
      ],
    },

    // The locales to include.
    locales: ['fr'],
    localeTexts: {
      fr: {
        bannerDescription: 'Un cookie nécessaire mémorise le thème. Le cookie de session est utilisé uniquement si vous vous connectez. Aucun cookie publicitaire ou de mesure d’audience.',
      },
    },
  },
  dayjs: {
    locales: ['fr', 'en'],
    plugins: ['relativeTime', 'utc', 'timezone'],
    defaultLocale: 'fr',
    defaultTimezone: 'Europe/Paris',
  },
  eslint: {
    config: {
      stylistic: true,

    },
  },
  i18n: {
    locales: 
    [
      // Contenu uniquement en français : en.json est conservé mais la locale
      // "en" est désactivée pour éviter des pages /en mêlant interface anglaise et articles français
      { "code": "fr", "language": "fr-FR", "file": "fr.json" }
    ],
    defaultLocale: 'fr',
    detectBrowserLanguage: false,
    defaultLocaleRouteNameSuffix: 'false',
    vueI18n: 'i18n.config.js',
    langDir: './locales'
  },
  sentry: {
    // Depuis Sentry 11, sentry.server.config est intégré au build Nitro et
    // s'initialise au démarrage : plus d'autoInjectServerSentry ni d'import-in-the-middle.
    // Aucune fonction de sourcemaps Sentry : 'disable-upload' (debug IDs injectés)
    // ajoutait environ 770 Mo au build et dépassait les 4 Gi de buildkit en CI
    // (OOMKilled, develop #132 et #133). À revoir le jour où on enverra les
    // sourcemaps à Bugsink
    sourcemaps: { disable: true },
    // Le plugin de build envoie sinon sa télémétrie à sentry.io à chaque build
    telemetry: false,
  },
  components: [
    '~/components', {
      path: '~/pages',
      pattern: '*/components/**',
      pathPrefix: true
    }
  ],
  experimental: {
    cookieStore: true
  }
})
