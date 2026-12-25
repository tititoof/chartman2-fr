import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { describe, expect, it, vi } from 'vitest'
import chunkErrorPlugin from '~/plugins/chunk-error.client'

const { addRouteMiddleware, reloadNuxtApp } = vi.hoisted(() => ({
  addRouteMiddleware: vi.fn(),
  reloadNuxtApp: vi.fn(),
}))
mockNuxtImport('addRouteMiddleware', () => addRouteMiddleware)
mockNuxtImport('reloadNuxtApp', () => reloadNuxtApp)

function setup() {
  const hooks: Record<string, () => void> = {}
  const nuxtApp = {
    hook: (name: string, fn: () => void) => {
      hooks[name] = fn
    },
  }
  ;(chunkErrorPlugin as unknown as (app: typeof nuxtApp) => void)(nuxtApp)
  return hooks
}

describe('chunk-error plugin', () => {
  it('reloads on a missing chunk only, not on a new build', () => {
    const hooks = setup()
    expect(Object.keys(hooks)).toEqual(['app:chunkError'])

    hooks['app:chunkError']!()

    expect(reloadNuxtApp).toHaveBeenCalledWith({ path: '/', persistState: true })
  })

  it('reloads the requested page when the chunk is missing during a navigation', () => {
    const hooks = setup()
    const middleware = addRouteMiddleware.mock.calls.at(-1)![0]
    middleware({ fullPath: '/articles' })

    hooks['app:chunkError']!()

    expect(reloadNuxtApp).toHaveBeenCalledWith({ path: '/articles', persistState: true })
  })
})
