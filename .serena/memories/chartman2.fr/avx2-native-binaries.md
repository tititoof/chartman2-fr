# Native binaries and AVX2 (Jenkins agents)

- Agents `agent-vuejs-*` run in the homelab cluster on CPUs without AVX2 (Xeon X3430/X3440, i3 540: cyric, ilmater, baine, gond; mystra unchecked). A native Node binary built for AVX2 dies with `Illegal instruction`, exit 132, typically in `postinstall: nuxt prepare` (install, tests and build never start).
- Failure depends on the agent: `main` was green on one agent while `develop` and PRs were red on others. Not a PR defect; do not "fix" the PR.
- Known cases, both in `pnpm-workspace.yaml` `overrides`: rollup >= 4.67 → `@rollup/wasm-node`; `oxc-parser` / `oxc-transform` pinned to 0.154.0 (0.160 crashes, PR #105; deliberately below `@nuxtjs/i18n` 10.7's `^0.160` range). Lift the oxc pin when 0.160+ stops crashing; check before bumping oxc, rollup, rolldown, lightningcss.
- Find the culprit on `homelab-cyric` (no AVX2, Docker, glibc like the agents): `node:26-slim`, `pnpm install --frozen-lockfile --ignore-scripts`, then `node -e 'require("<abs path>.node")'` for each `*.node` under `node_modules/.pnpm`: exit 132 = culprit. Then run `nuxt prepare`, `eslint .`, `pnpm run test:ci-cd`, `pnpm run build` there.
- Hub tooling: `ssh_execute` times out at 30 s, so start long jobs with `setsid sh job.sh > out 2>&1 < /dev/null &` and poll. `ssh_upload` cannot see local files: compare `sha256sum` of a lockfile regenerated on the box instead. Docker as root leaves root-owned files: `docker run --rm -v /tmp:/t node:26-slim rm -rf /t/<dir>`.
- `mcp-agent` has no sudo and no kubeconfig on the nodes, so the node hosting an agent pod is unknown.
