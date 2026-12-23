# IT Service Desk — KubeSOC-CI

Application web **IT Service Desk** conçue comme support applicatif pour le projet **KubeSOC-CI** (plateforme CI/CD intégrant Jenkins, Kubernetes et Elastic Stack).

## Stack technique

- **Backend** : Node.js (≥ 20), Express
- **Frontend** : HTML5, CSS3, JavaScript vanilla (interface responsive, moderne et minimaliste)
- **Base de données** : PostgreSQL (`pg`)
- **Authentification** : JWT (`jsonwebtoken`) et hachage de mots de passe (`bcrypt`)
- **Logging** : Pino au format JSON sur `stdout`, conforme au schéma **ECS (Elastic Common Schema 8.11.0)**
- **Tests** : Jest, Supertest (`pg-mem` en fallback local sans instance PostgreSQL)

## Structure du projet

```text
.
├── .gitignore
├── README.md
└── application/
    ├── .env.example
    ├── package.json
    ├── jest.config.js
    ├── scripts/
    │   └── build.js                # Vérification syntaxique et contrôle des assets
    ├── db/
    │   ├── migrations/
    │   │   └── 001_initial_schema.sql
    │   ├── migrate.js              # Exécution transactionnelle des migrations SQL
    │   └── seed.js                 # Insertion idempotente des comptes et tickets de démonstration
    ├── public/
    │   ├── index.html              # Interface web (connexion + gestion des tickets)
    │   ├── styles.css              # Styles minimalistes et responsives
    │   └── app.js                  # Logique client (authentification, création/consultation/édition)
    ├── src/
    │   ├── config/env.js           # Chargement et validation des variables d'environnement
    │   ├── db/pool.js              # Pool PostgreSQL et vérification de disponibilité
    │   ├── logger/ecsLogger.js     # Logger Pino ECS + rédaction des secrets
    │   ├── middleware/             # Journalisation HTTP, auth JWT, RBAC, gestion d'erreurs
    │   ├── repositories/           # Accès SQL paramétré (users, tickets)
    │   ├── services/               # Logique métier et validation (auth, tickets)
    │   ├── routes/                 # Endpoints DevOps, authentification et tickets
    │   ├── app.js                  # Assemblage de l'application Express
    │   └── server.js               # Démarrage sur 0.0.0.0:3000 et arrêt propre (SIGTERM/SIGINT)
    └── tests/
        ├── helpers/testDb.js       # Helper PostgreSQL réel ou pg-mem + capture de logs ECS
        ├── unit/                   # Tests unitaires
        ├── integration/            # Tests d'intégration API + RBAC + logs ECS
        └── smoke/                  # Smoke tests HTTP (local ou cible distante)
```

## Installation

### Prérequis

- Node.js **20+** et npm **10+**
- PostgreSQL **14+** (pour l'exécution en local ou en environnement déployé)

### 1. Installer les dépendances

```bash
cd application
npm ci
```

### 2. Configurer les variables d'environnement

Copiez le fichier d'exemple et renseignez vos propres valeurs locales (le fichier `.env` est ignoré par Git) :

```bash
cp .env.example .env
```

Variables principales :

| Variable | Obligatoire | Défaut | Description |
| --- | --- | --- | --- |
| `DATABASE_URL` | Oui | — | Chaîne de connexion PostgreSQL (`postgres://...`) |
| `JWT_SECRET` | Oui | — | Clé secrète de signature JWT (générer via `openssl rand -hex 32`) |
| `APP_VERSION` | Non | `0.0.0-dev` | Version applicative exposée sur `GET /version` et dans les logs ECS |
| `DEPLOYMENT_ID` | Non | `local` | Identifiant de déploiement exposé sur `GET /version` et dans les logs ECS |
| `PORT` | Non | `3000` | Port d'écoute HTTP |
| `HOST` | Non | `0.0.0.0` | Interface d'écoute réseau |
| `JWT_EXPIRES_IN` | Non | `8h` | Durée de validité des jetons JWT |
| `LOG_LEVEL` | Non | `info` | Niveau de logs Pino (`debug`, `info`, `warn`, `error`) |
| `DEMO_ADMIN_PASSWORD` | Pour le seed | — | Mot de passe du compte administrateur de démonstration (min. 8 caractères) |
| `DEMO_USER_PASSWORD` | Pour le seed | — | Mot de passe des comptes utilisateurs de démonstration (min. 8 caractères) |

> **Sécurité** : aucun secret ni mot de passe n'est stocké dans le dépôt Git. Les mots de passe de démonstration sont fournis uniquement par variables d'environnement au moment du seed et ne sont jamais journalisés.

### 3. Appliquer les migrations et charger les données de démonstration

```bash
cd application
npm run db:migrate
npm run db:seed
```

Comptes de démonstration créés par `npm run db:seed` :

- **Administrateur** : `admin@kubesoc.local` (mot de passe défini par `DEMO_ADMIN_PASSWORD`)
- **Utilisateurs** : `alice@kubesoc.local`, `bob@kubesoc.local` (mot de passe défini par `DEMO_USER_PASSWORD`)

## Exécution

```bash
cd application
npm run build
npm start
```

L'application écoute par défaut sur `http://0.0.0.0:3000`.

## Endpoints exposés

### Intégration DevOps & Observabilité

- `GET /health` : sonde de vivacité (*liveness*), retourne `200 OK` (`status`, `uptime`, `timestamp`).
- `GET /ready` : sonde de disponibilité (*readiness*), vérifie la connexion PostgreSQL (`SELECT 1`). Retourne `200` si disponible, `503` sinon.
- `GET /version` : retourne `service`, `version` (`APP_VERSION`) et `deploymentId` (`DEPLOYMENT_ID`).

### Authentification & Tickets

- `POST /login` : authentification par `{ email, password }`, retourne un JWT et le profil utilisateur.
- `POST /logout` : journalise la déconnexion côté serveur (nécessite un Bearer token).
- `GET /api/auth/me` : retourne le profil de l'utilisateur authentifié.
- `GET /api/tickets` : liste les tickets (ses propres tickets pour `user`, tous les tickets pour `admin`). Filtres optionnels : `?status=...&priority=...`.
- `GET /api/tickets/:id` : détail d'un ticket (propriétaire ou `admin`).
- `POST /api/tickets` : création d'un ticket d'incident (`{ title, description }`), statut initial `open`, priorité initiale `medium`.
- `PATCH /api/tickets/:id` : mise à jour du `status` (`open`, `in_progress`, `resolved`, `closed`) et/ou de la `priority` (`low`, `medium`, `high`, `critical`) — **réservé au rôle `admin`**.

## Journalisation ECS (Elastic Stack)

Tous les logs sont écrits en JSON sur `stdout` avec les champs ECS standards :

- `@timestamp`, `ecs.version`, `log.level`, `message`
- `service.name`, `service.version`, `service.environment`, `labels.deployment_id`
- Requêtes HTTP (`event.action: "http_request"`, `http.request.method`, `http.response.status_code`, `url.path`, `event.duration`, `client.ip`, `trace.id`)
- Événements d'authentification (`event.category: ["authentication"]`, `event.action: "user_login" | "user_logout"`, `event.outcome: "success" | "failure"`)
- Accès refusés 401/403 (`event.type: ["denied"]`, `event.action: "access_denied"`, `http.response.status_code`, `user`, `client.ip`)
- Rédaction automatique Pino (`[REDACTED]`) des champs sensibles (`password`, `token`, `secret`, en-têtes `Authorization` et `Cookie`).

## Tests

Depuis le répertoire `application/` :

```bash
# Vérification du build (syntaxe JS + présence des assets et migrations)
npm run build

# Tests unitaires
npm run test:unit

# Tests d'intégration (utilise pg-mem par défaut, ou PostgreSQL réel si TEST_DATABASE_URL est défini)
npm run test:integration

# Smoke tests HTTP (démarre un serveur éphémère en local, ou teste une instance déployée via SMOKE_BASE_URL)
npm run test:smoke
```

### Exécution dans un pipeline CI/CD (ex. Jenkins / Kubernetes)

```bash
# Tests d'intégration contre un conteneur PostgreSQL dédié
TEST_DATABASE_URL="postgres://user:pass@postgres:5432/it_service_desk_test" npm run test:integration

# Smoke tests post-déploiement sur un service Kubernetes
SMOKE_BASE_URL="http://it-service-desk.staging.svc.cluster.local:3000" \
SMOKE_EMAIL="admin@kubesoc.local" \
SMOKE_PASSWORD="$SMOKE_ADMIN_PASSWORD" \
npm run test:smoke
```
