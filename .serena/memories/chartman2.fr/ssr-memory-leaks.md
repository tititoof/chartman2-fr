# SSR memory leaks (Nitro server in prod)

- Never use a component that subscribes to a module-level/global emitter in `setup()` and unsubscribes in `onUnmounted()`: `onUnmounted` never runs during SSR, so each render keeps its whole Vue app alive. This was `nuxt-snackbar` (vue3-snackbar + `tiny-emitter/instance`), ~2.8 MB per page, removed in PR #81. Notifications use `v-snackbar` (`page-snackbar`, `AppSnackbar`).
- Check a suspected leak: hit `/` a few hundred times, then force GC. Heap should stay ~40 MB; RSS growth alone is not a leak.
- Inspect a running container: `kill -USR1 1` opens the inspector on 127.0.0.1:9229 inside the container; drive it with a small Node script over CDP (`HeapProfiler.collectGarbage`, `startSampling`, `takeHeapSnapshot`). Restart the container afterwards to close the inspector.
- In a snapshot, find retainers from GC roots while ignoring "pair in WeakMap" edges, or Vue's per-app caches show up as false retainers.
