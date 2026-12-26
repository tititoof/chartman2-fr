// Scan Trivy de l'image, non bloquant, envoyé à DefectDojo (lab DevSecOps, épisode 5).
// L'image est lue dans le registry, où BuildKit vient de la pousser : l'agent
// n'a plus de démon Docker local.
def scanImageToDefectDojo(String image) {
    def status = 0
    container('trivy') {
        // --server : la base de vulnérabilités est celle du serveur Trivy du
        // cluster (lab-iac, k8s/trivy), rien à télécharger depuis l'agent
        status = sh(returnStatus: true, script: """
            trivy image \
                --server http://trivy.trivy.svc:4954 \
                --exit-code 0 \
                --ignore-unfixed \
                --no-progress \
                --quiet \
                --format json \
                --output trivy-image.json \
                ${image}
        """)
    }
    // Non bloquant, même si Trivy échoue (serveur injoignable, registry…)
    if (status != 0) {
        echo "Trivy en échec (code ${status}) : scan de l'image sauté, non bloquant"
        return
    }
    printTrivySummary('trivy-image.json')
    archiveArtifacts artifacts: 'trivy-image.json', allowEmptyArchive: true
    sendToDefectDojo('trivy-image.json', 'Trivy Scan', 'Image Docker')
}

// Scan Trivy des dépendances déclarées dans pnpm-lock.yaml, non bloquant, envoyé à
// DefectDojo. Complète le scan de l'image : une CVE d'un paquet npm y est visible
// sur toutes les branches, alors que l'image n'est construite que pour develop et main.
def scanDependenciesToDefectDojo() {
    def status = 0
    container('trivy') {
        status = sh(returnStatus: true, script: '''
            trivy fs \
                --server http://trivy.trivy.svc:4954 \
                --scanners vuln \
                --skip-dirs node_modules \
                --exit-code 0 \
                --ignore-unfixed \
                --no-progress \
                --quiet \
                --format json \
                --output trivy-deps.json \
                .
        ''')
    }
    if (status != 0) {
        echo "Trivy en échec (code ${status}) : scan des dépendances sauté, non bloquant"
        return
    }
    printTrivySummary('trivy-deps.json')
    archiveArtifacts artifacts: 'trivy-deps.json', allowEmptyArchive: true
    sendToDefectDojo('trivy-deps.json', 'Trivy Scan', 'Dépendances (Trivy)')
}

def printTrivySummary(String report) {
    withEnv(["TRIVY_REPORT=${report}"]) {
        sh '''
            python3 -c 'import json, collections, os
d = json.load(open(os.environ["TRIVY_REPORT"]))
c = collections.Counter(v["Severity"] for r in d.get("Results", []) for v in r.get("Vulnerabilities") or [])
print("Trivy (CVE corrigeables) :", dict(c) or "aucune")'
        '''
    }
}

// Alertes ouvertes du projet SonarQube, envoyées à DefectDojo au format générique
// (.ci/sonar-to-defectdojo.py). À appeler dans withSonarQubeEnv() et avec SONAR_URL,
// une fois l'analyse traitée par SonarQube. Jamais bloquant.
def sendSonarQubeToDefectDojo(String projectKey) {
    def status = sh(returnStatus: true, script: "python3 .ci/sonar-to-defectdojo.py '${projectKey}' sonarqube-findings.json")
    if (status != 0) {
        echo "Export des alertes SonarQube échoué (code ${status}), non bloquant"
        return
    }
    archiveArtifacts artifacts: 'sonarqube-findings.json', allowEmptyArchive: true
    sendToDefectDojo('sonarqube-findings.json', 'Generic Findings Import', 'SonarQube')
}

// Envoie un rapport sur le même test à chaque build (reimport-scan) : DefectDojo
// reconnaît les alertes connues et ferme celles qui ont disparu. Jamais bloquant.
def sendToDefectDojo(String report, String scanType, String testTitle) {
    withEnv(["DD_REPORT=${report}", "DD_SCAN_TYPE=${scanType}", "DD_TEST_TITLE=${testTitle}"]) {
        withCredentials([string(credentialsId: 'defectdojo-token', variable: 'DD_TOKEN')]) {
            // Guillemets simples : le jeton est lu par le shell, jamais interpolé par Groovy
            sh '''
                curl -sS --fail-with-body -m 120 -o dd-response.json \
                    -X POST "https://defectdojo.chartman2-fr.ovh/api/v2/reimport-scan/" \
                    -H "Authorization: Token $DD_TOKEN" \
                    -F "scan_type=$DD_SCAN_TYPE" \
                    -F "file=@$DD_REPORT" \
                    -F "product_type_name=Sites web" \
                    -F "product_name=chartman2.fr" \
                    -F "engagement_name=CI $BRANCH_NAME" \
                    -F "test_title=$DD_TEST_TITLE" \
                    -F "auto_create_context=true" \
                    -F "close_old_findings=true" \
                && echo "Rapport $DD_SCAN_TYPE envoyé à DefectDojo" \
                || echo "Envoi à DefectDojo échoué (non bloquant)"
            '''
        }
    }
}

// Versions CalVer AAAA.M.N (.ci/calver.sh) : « next » donne la prochaine version
// d'après les tags Forgejo, « release VERSION » crée le tag et la release.
def calver(String args) {
    withCredentials([string(credentialsId: 'forgejo-release-token', variable: 'FORGEJO_TOKEN')]) {
        return sh(returnStdout: true, script: "bash .ci/calver.sh ${args}").trim()
    }
}

// Construit l'image avec BuildKit sans root (conteneur buildkit du pod), la pousse
// vers le registry du homelab et vers ghcr.io sous chacun des tags, puis la scanne.
def buildAndPushImage(List<String> tags, String appVersion) {
    def images = tags.collect { t ->
        "registry.chartman2-fr.ovh/frontend-chartman2fr:${t},ghcr.io/tititoof/frontend-chartman2fr:${t}"
    }.join(',')
    def cache = 'registry.chartman2-fr.ovh/frontend-chartman2fr:buildcache'
    // Bugsink : environnement et version dépendent de la branche, pas du fichier
    // d'environnement (commun au staging et à la prod)
    def appEnvironment = env.BRANCH_NAME == 'main' ? 'production' : 'staging'
    withCredentials([
        file(credentialsId: 'frontend-chartman2-fr-env', variable: 'ENV_FILE'),
        string(credentialsId: 'ghcr-token', variable: 'CR_PAT'),
    ]) {
        container('buildkit') {
            // Identifiants ghcr.io dans un fichier temporaire, jamais dans la ligne de commande.
            // Guillemets simples : le jeton est lu par le shell, jamais interpolé par Groovy.
            sh '''
                umask 077
                mkdir -p "$WORKSPACE_TMP/docker"
                printf '{"auths":{"ghcr.io":{"auth":"%s"}}}' "$(printf 'tititoof:%s' "$CR_PAT" | base64 -w0)" \
                    > "$WORKSPACE_TMP/docker/config.json"
            '''
            // Les variables du fichier d'environnement deviennent des build-args, sans être
            // affichées : set +x coupe la trace de « sh -xe », qui montrerait leurs valeurs
            sh """
                set +x
                BUILD_ARGS=\$(grep -vE '^[[:space:]]*#|^[[:space:]]*\$|^(APP_ENVIRONMENT|APP_VERSION)=' "\$ENV_FILE" | sed 's/^/--opt build-arg:/' | tr '\\n' ' ')
                BUILD_ARGS="\$BUILD_ARGS --opt build-arg:APP_ENVIRONMENT=${appEnvironment} --opt build-arg:APP_VERSION=${appVersion}"
                # container() transmet l'environnement de l'agent (HOME=/home/jenkins, absent
                # de l'image BuildKit) : buildkitd sans root a besoin de son propre HOME.
                # BUILDCTL_CONNECT_RETRIES_MAX : 10 par défaut, soit ~2 s d'attente (pause de
                # 0,1 s + 0,02 s par essai), trop court au premier build sur un nœud
                # (« could not connect … after 10 trials », develop #139) ; 60 laisse ~43 s
                HOME=/home/user DOCKER_CONFIG="\$WORKSPACE_TMP/docker" BUILDCTL_CONNECT_RETRIES_MAX=60 buildctl-daemonless.sh build \
                    --frontend dockerfile.v0 \
                    --local context=. \
                    --local dockerfile=. \
                    --opt filename=Dockerfile.prod \
                    \$BUILD_ARGS \
                    --import-cache type=registry,ref=${cache} \
                    --export-cache type=registry,ref=${cache},mode=max \
                    --output type=image,\\"name=${images}\\",push=true
            """
            sh 'rm -rf "$WORKSPACE_TMP/docker"'
        }
    }
    scanImageToDefectDojo("registry.chartman2-fr.ovh/frontend-chartman2fr:${tags[0]}")
}

pipeline {
    agent {
        node {
            label 'agent_vuejs_1'
        }
    }

    // Un build à la fois par branche : deux pushes rapprochés lançaient deux builds
    // en parallèle, qui redéployaient le staging pendant que E2E et DAST testaient
    // l'autre version, et le second buildkitd ne démarrait pas (develop #130, #135)
    options {
        disableConcurrentBuilds()
    }

    environment {
        FORGEJO_REPO = 'toofytroll/frontend-chartman2-fr.ovh'
    }

    stages {
        // Secrets dans tout l'historique git (gitleaks, environ 1 s). Bloquant, contrairement
        // à Trivy : un secret poussé est déjà un incident. Les alertes examinées et
        // acceptées sont dans .gitleaksignore ; --redact garde les valeurs hors du rapport.
        stage('Secrets') {
            steps {
                script {
                    def status = 0
                    container('gitleaks') {
                        status = sh(returnStatus: true, script: '''
                            gitleaks git . --redact --no-banner --exit-code 1 \
                                --report-format json --report-path gitleaks.json
                        ''')
                    }
                    archiveArtifacts artifacts: 'gitleaks.json', allowEmptyArchive: true
                    sendToDefectDojo('gitleaks.json', 'Gitleaks Scan', 'Secrets (Gitleaks)')
                    if (status != 0) {
                        error("gitleaks : code ${status}, voir gitleaks.json ou DefectDojo")
                    }
                }
            }
        }
        // Dépendances (Trivy fs sur pnpm-lock.yaml), non bloquant
        stage('Dependencies') {
            steps {
                script {
                    scanDependenciesToDefectDojo()
                }
            }
        }
        stage('Build') {
            steps {
                script {
                    echo 'Building..'
                    sh('''
                        rm -Rf ./node_modules
                        pnpm install
                        pnpm build
                    ''')

                }
            }
        }
        // Bloquant sur les erreurs, pas sur les avertissements. Après le Build :
        // la config ESLint étend .nuxt/eslint.config.mjs, généré par « nuxt prepare »
        // (postinstall de pnpm install)
        // Le rapport JSON part dans DefectDojo (avertissements compris) ; en cas
        // d'erreur, ESLint est relancé avec la sortie lisible avant d'arrêter le build.
        stage('Lint') {
            steps {
                script {
                    def status = sh(returnStatus: true, script: 'pnpm exec eslint . --format json --output-file eslint.json')
                    archiveArtifacts artifacts: 'eslint.json', allowEmptyArchive: true
                    if (fileExists('eslint.json')) {
                        sendToDefectDojo('eslint.json', 'ESLint Scan', 'ESLint')
                    }
                    if (status != 0) {
                        sh 'pnpm run lint'
                        error("ESLint : code ${status}")
                    }
                }
            }
        }
        stage('Test') {
            steps {
                // Bloquant : un test en échec arrête le pipeline avant l'analyse Sonar,
                // la construction de l'image et le déploiement
                sh 'pnpm run test:ci-cd'
            }
        }
        stage('SonarQube Quality Gate') {
            // Une seule analyse à la fois sur le projet SonarQube : sinon deux builds
            // (PR et develop) peuvent envoyer des analyses datées dans le désordre,
            // et SonarQube rejette la plus récente (« Date of analysis cannot be older… »)
            options {
                lock(resource: 'sonarqube-frontend-chartman2')
            }
            steps {
                echo 'Check quality..'
                script {
                    def scannerHome = tool 'sonarqube-scanner';
                    def sonarqubeBranch = 'frontend-chartman2-fr.ovh';
                    // Dernière release CalVer : en mode « Previous version », le nouveau
                    // code de SonarQube part de la dernière release (sans version, il
                    // n'avait pas de référence et tout app/ pouvait compter comme nouveau)
                    def sonarqubeVersion = calver('current');
                    withCredentials([string(credentialsId: 'sonarqube-server', variable: 'SONAR_URL')]) {
                        // Le jeton vient de withSonarQubeEnv() (variable SONAR_TOKEN, lue par le
                        // scanner) : pas de sonar.login, déprécié et déjà ignoré quand SONAR_TOKEN
                        // est défini. \$SONAR_URL est lu par le shell, jamais interpolé par Groovy
                        withSonarQubeEnv() {
                            if (env.BRANCH_NAME == 'main') {
                                sonarqubeBranch = 'frontend-chartman2-fr.ovh'
                            }
                            sh "${scannerHome}/bin/sonar-scanner \
                                    -Dsonar.projectKey=${sonarqubeBranch} \
                                    -Dsonar.projectVersion=${sonarqubeVersion} \
                                    -Dsonar.sources='app' \
                                    -Dsonar.exclusions=public/**/* \
                                    -Dsonar.host.url=\$SONAR_URL \
                                    -Dsonar.testExecutionReportPaths=sonar-report.xml \
                                    -Dsonar.javascript.lcov.reportPaths=./coverage/lcov.info \
                                    -Dsonar.javascript.node.maxspace=4096"
                        }
                    }
                }
            }
        }
        stage("Quality Gate") {
            steps {
                script {
                    withSonarQubeEnv() {
                        sleep(10)
                        timeout(time: 1, unit: 'HOURS') {
                            def qualitygate = waitForQualityGate()
                            // Avant le verdict : les alertes partent aussi quand la gate échoue
                            withCredentials([string(credentialsId: 'sonarqube-server', variable: 'SONAR_URL')]) {
                                sendSonarQubeToDefectDojo('frontend-chartman2-fr.ovh')
                            }
                            if (qualitygate.status != "OK") {
                                env.WORKSPACE = pwd()
                                error "Pipeline aborted due to quality gate coverage failure: ${qualitygate.status}"
                            }
                        }
                    }
                }
            }
        }
        stage('Github update') {
            steps {
                script {
                    def giteaBranch = env.BRANCH_NAME;
                    if (env.BRANCH_NAME.startsWith('PR')) {
                        echo "PR branch"
                    } else {
                        if (env.BRANCH_NAME == 'main') {
                            withCredentials([string(credentialsId: 'github-token', variable: 'GITHUB_CREDENTIALS')]) {
                                sh '''
                                    if git remote | grep github > /dev/null; then
                                        git remote rm github
                                    fi
                                    if [ -f ../.ssh/id_ed25519.pub ]
                                    then
                                        rm ../.ssh/id_ed25519.pub
                                    fi
                                    git remote add github https://$GITHUB_CREDENTIALS@github.com/tititoof/chartman2-fr.git
                                '''
                                sh """
                                    git config --global user.email "chartmann.35@gmail.com"
                                    git config --global user.name "Christophe Hartmann"
                                    touch github-update.txt
                                    touch ./.sonarcloud.properties
                                    echo "sonar.sources=app" >> ./.sonarcloud.properties
                                    echo "sonar.exclusions=test/**/*, coverage/**/*" >> ./.sonarcloud.properties
                                    echo "sonar.testExecutionReportPaths=test-report.xml" >> ./.sonarcloud.properties
                                    echo "sonar.javascript.lcov.reportPaths=./coverage/lcov.info" >> ./.sonarcloud.properties
                                    git add .
                                    git commit -m "feat(github): update repository"
                                    git push -f github HEAD:main
                                """
                            }
                        }
                        if (env.BRANCH_NAME == 'develop') {
                            withCredentials([string(credentialsId: 'github-token', variable: 'GITHUB_CREDENTIALS')]) {

                                sh '''
                                    if [ -f ../.ssh/id_ed25519.pub ]
                                    then
                                        rm ../.ssh/id_ed25519.pub
                                    fi
                                    if [ -f ~/.ssh/id_ed25519.pub ]
                                    then
                                        rm ~/.ssh/id_ed25519.pub
                                    fi
                                    if git remote | grep github > /dev/null; then
                                        git remote rm github
                                    fi
                                    git remote add github https://$GITHUB_CREDENTIALS@github.com/tititoof/chartman2-fr.git
                                '''
                                sh """
                                    git config --global user.email "chartmann.35@gmail.com"
                                    git config --global user.name "Christophe Hartmann"
                                    touch github-update.txt
                                    touch ./.sonarcloud.properties
                                    echo "sonar.sources=app" >> ./.sonarcloud.properties
                                    echo "sonar.exclusions=test/**/*, coverage/**/*" >> ./.sonarcloud.properties
                                    echo "sonar.testExecutionReportPaths=test-report.xml" >> ./.sonarcloud.properties
                                    echo "sonar.javascript.lcov.reportPaths=./coverage/lcov.info" >> ./.sonarcloud.properties
                                    git add .
                                    git commit -m "feat(github): update repository"
                                    git push -f github HEAD:develop
                                """
                            }
                        }
                        echo 'Github finished'
                    }
                }
            }
        }
        stage('Build HomeLab') {
            when { anyOf { branch 'develop'; branch 'main' } }
            steps {
                script {
                    if (env.BRANCH_NAME == 'main') {
                        // La version n'existe qu'une fois la release créée, après le
                        // déploiement : un build en échec ne consomme pas de numéro
                        env.APP_RELEASE = calver('next')
                        echo "Version ${env.APP_RELEASE}"
                        buildAndPushImage(['latest', env.APP_RELEASE], env.APP_RELEASE)
                    } else {
                        // Staging : le SHA court, attendu tel quel par le stage DAST
                        buildAndPushImage(['staging'], (env.GIT_COMMIT ?: 'unknown').take(7))
                    }
                }
            }
        }
        stage('Deploy') {
            steps {
                withCredentials([string(credentialsId: 'coolify-token', variable: 'COOLIFY_TOKEN')]) {
                    script {
                        // Tags portés par les applications dans Coolify
                        def tags = [develop: 'chartman2-fr-staging', main: 'frontend-chartman2-fr-production']
                        def tag = tags[env.BRANCH_NAME]
                        if (tag) {
                            // Un tag inconnu renvoie « No resources found with this tag » : l'étape
                            // doit alors échouer, au lieu de laisser croire que le déploiement a eu lieu
                            sh """#!/bin/bash
                                set -eo pipefail
                                resp=\$(curl -sS --fail-with-body -X POST 'http://coolify.chartman2-fr.ovh:8000/api/v1/deploy?tag=${tag}' \
                                    --header "Authorization: Bearer \$COOLIFY_TOKEN")
                                echo "\$resp"
                                if echo "\$resp" | grep -q 'No resources found'; then exit 1; fi
                            """
                        }
                    }
                    echo 'Deploy finished'
                }
            }
        }
        // Tag et release Forgejo de la version déployée en prod, avec la liste des
        // commits depuis la version précédente
        stage('Release') {
            when { branch 'main' }
            steps {
                script {
                    echo calver("release ${env.APP_RELEASE}")
                }
            }
        }
        // Smoke tests Playwright du staging, une fois la nouvelle version en ligne : les pages
        // principales répondent sans erreur JS, Mermaid s'affiche, le formulaire de contact
        // valide sans rien envoyer. Vitest monte les composants seuls et ne voit pas une page
        // rendue par le serveur (500 de pinia, plugin cassé…). Non bloquant pour l'instant.
        stage('E2E') {
            // beforeAgent : ne pas démarrer le pod Playwright (image ≈ 2 Go) sur les autres branches
            when {
                beforeAgent true
                branch 'develop'
            }
            agent { label 'agent_playwright' }
            steps {
                script {
                    def version = (env.GIT_COMMIT ?: '').take(7)
                    def target = 'https://staging-frontend.chartman2-fr.ovh'
                    def status = 0
                    container('playwright') {
                        // Seul @playwright/test est installé, pas tout le projet. Sa version doit
                        // être celle de l'image (lab-iac, var.playwright_image), sinon Playwright
                        // ne trouve pas les navigateurs
                        status = sh(returnStatus: true, script: """#!/bin/bash
                            ok=0
                            for i in \$(seq 1 60); do
                                if curl -sf --max-time 10 ${target}/ | grep -q 'appVersion:"${version}"'; then ok=1; break; fi
                                sleep 15
                            done
                            if [ \$ok != 1 ]; then echo "Le staging ne sert pas ${version} après 15 min"; exit 3; fi
                            PW_VERSION=\$(node -p "require('./package.json').devDependencies['@playwright/test']")
                            npm i --prefix /tmp/pw --no-save --no-package-lock --silent "@playwright/test@\$PW_VERSION" || exit 3
                            ln -sfn /tmp/pw/node_modules node_modules
                            CI=true PLAYWRIGHT_BASE_URL=${target} npx playwright test
                        """)
                    }
                    if (status == 3) {
                        echo "Playwright n'a pas pu tester le staging (code ${status}) : non bloquant"
                    } else {
                        echo status == 0 ? 'Smoke tests E2E OK' : "Smoke tests E2E en échec (code ${status}, non bloquant)"
                        junit testResults: 'playwright-results.xml', allowEmptyResults: true, skipMarkingBuildUnstable: true
                        archiveArtifacts artifacts: 'playwright-report/**', allowEmptyArchive: true
                    }
                }
            }
        }
        // Scan DAST passif (ZAP baseline) du staging, une fois la nouvelle version en ligne :
        // ZAP parcourt le site et analyse les réponses (en-têtes, cookies, CSP…) sans rien
        // attaquer. Non bloquant pour l'instant : les alertes vont dans DefectDojo, les
        // règles acceptées (avec leur raison) dans .zap/rules.tsv.
        stage('DAST') {
            // beforeAgent : ne pas démarrer le pod ZAP (image ≈ 1,5 Go) sur les autres branches
            when {
                beforeAgent true
                branch 'develop'
            }
            agent { label 'agent_zap' }
            steps {
                script {
                    def version = (env.GIT_COMMIT ?: '').take(7)
                    def target = 'https://staging-frontend.chartman2-fr.ovh'
                    def status = 0
                    container('zap') {
                        status = sh(returnStatus: true, script: """#!/bin/bash
                            # Coolify déploie en asynchrone : attendre que le staging serve ce commit
                            ok=0
                            for i in \$(seq 1 60); do
                                if curl -sf --max-time 10 ${target}/ | grep -q 'appVersion:"${version}"'; then ok=1; break; fi
                                sleep 15
                            done
                            if [ \$ok != 1 ]; then echo "Le staging ne sert pas ${version} après 15 min"; exit 3; fi
                            cp .zap/rules.tsv /zap/wrk/rules.tsv
                            # -I : les avertissements ne font pas échouer ; -m 2 : 2 min d'exploration
                            zap-baseline.py -t ${target} -c rules.tsv -m 2 -I \
                                -x zap-report.xml -r zap-report.html
                            code=\$?
                            cp /zap/wrk/zap-report.xml /zap/wrk/zap-report.html . 2>/dev/null || true
                            exit \$code
                        """)
                        // 0 : rien à signaler ; 1 : règles en FAIL ; 2 : avertissements ; 3 : erreur
                        if (status == 3 || !fileExists('zap-report.xml')) {
                            echo "ZAP n'a pas pu scanner le staging (code ${status}) : non bloquant"
                        } else {
                            echo "ZAP baseline terminé (code ${status}, non bloquant)"
                            archiveArtifacts artifacts: 'zap-report.xml,zap-report.html', allowEmptyArchive: true
                            sendToDefectDojo('zap-report.xml', 'ZAP Scan', 'ZAP (staging)')
                        }
                    }
                }
            }
        }
    }
}