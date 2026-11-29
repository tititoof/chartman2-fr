# Renovate PRs and the CI

- pnpm 11 enforces `minimumReleaseAge` (24 h) in CI: a Renovate PR for a package published less than 24 h ago fails in the Build stage with `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`. Not a code issue: rebuild `develop` once the newest package listed in the log is 24 h old.
- Merge Renovate PRs one at a time and wait for the `develop` build: lockfile PRs conflict with each other on `pnpm-lock.yaml`; Renovate (CronJob in k3s, every 6 h at :17) rebases conflicted PRs on its next run. Manual run: `kubectl -n <ns> create job --from=cronjob/renovate renovate-manual-HHMM`.
- While a `develop` → `main` PR is open, Jenkins marks `develop` as `Branch$Dead` (folder `chartman2-fr` excludes branches filed as PRs): no `develop` build, no staging deploy, no E2E. Get `develop` green BEFORE opening the release PR. Recovery: close the PR, "Scan Repository Now" (manual, the MCP cannot), wait for green, reopen. Fixed 2026-11-21: Discover branches = All branches, so `develop` keeps building; the recovery above should no longer be needed.
- Several Renovate lockfile PRs at once: group them in one `feature/deps-*` branch (`pnpm update --lockfile-only <pkgs>` in `node:26-alpine`) rather than merging one by one; Renovate closes its PRs itself.
- Renovate namespace is `renovate`; job deadline raised to 7200 s (lab-iac 4ef7950) because 3600 s killed runs before this repo (3rd of 4).
- Deploy stage `curl: (22) … 401` = Coolify rejected `coolify-token` (Jenkins credential): renew the token in Coolify, not a code issue.
- Jenkins jobs: `chartman2-fr/frontend-chartman2-fr.ovh/<branch|PR-n>` (the MCP needs this full path). Prod answers on `https://chartman2-fr.ovh/` (`chartman2.fr` does not resolve); the deployed CalVer appears in the home page HTML, which is the quickest check without SSH.
- Before re-triggering `main`, check it is not already building/queued: a second run after a green one cuts another identical CalVer release.
- A SonarQube JS analysis crash (`grpc UNAVAILABLE`, `EXECUTION FAILURE`) is infra flakiness: rebuild.
- Renovate has `minimumReleaseAge: '1 day'` (lab-iac ee207cc, applied 2026-11-21): it no longer opens PRs the CI cannot install yet.
- SonarQube "New Code" is in *Previous version* mode: the Jenkinsfile passes `-Dsonar.projectVersion` from `calver('current')` (last CalVer tag). Without it every file counts as new code and `new_coverage` fails the gate. Same in candlekeep-frontend and -backend; `.ci/calver.sh` is identical in the 3 repos.
