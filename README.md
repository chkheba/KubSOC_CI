# IT Service Desk — KubeSOC-CI

Portail web **IT Service Desk** conçu comme support applicatif pour le projet **KubeSOC-CI** (plateforme CI/CD intégrant Jenkins, Kubernetes et Elastic Stack).

## Stack technique

- **Backend** : Node.js (≥ 20), Express
- **Frontend** : HTML5, CSS3, JavaScript vanilla (interface responsive sans dépendance CDN externe)
- **Base de données** : PostgreSQL (`pg`)
- **Authentification** : JWT (`jsonwebtoken`) et hachage de mots de passe (`bcrypt`)
- **Logging** : Pino JSON sur `stdout`, conforme **ECS (Elastic Common Schema 8.11.0)**
- **Tests** : Jest, Supertest (`pg-mem` en local ou PostgreSQL réel via `TEST_DATABASE_URL`)

## Rôles & fonctionnalités

### Matrice des 3 rôles (P0)

| Fonctionnalité | Utilisateur (`user`) | Technicien (`technician`) | Administrateur (`admin`) |
| --- | --- | --- | --- |
| Créer un ticket (catégorie, lieu, équipement) | Oui | Oui | Oui |
| Consulter / commenter ses tickets | Ses tickets | Tickets assignés / créés | Tous les tickets |
| Modifier un ticket (contrôlé) | Ses tickets `open` uniquement | Statut de ses tickets assignés | Tous les champs |
| Supprimer un ticket | Non (`403`) | Non (`403`) | Oui |
| Affecter un ticket à un technicien | Non (`403`) | Non (`403`) | Oui |
| Soumettre une résolution | Non (`403`) | Sur ses tickets assignés | Oui |
| Valider ou refuser une résolution | Non (`403`) | Non (`403`) | Oui |
| Gestion des utilisateurs (`Users`) | Non (`403`) | Non (`403`) | Oui |
| `System Status` & `Activity Logs` | Non (`403`) | Non (`403`) | Oui |
| Notifications internes & Profil | Oui | Oui | Oui |

### Cycle de vie d'un ticket

`open` → `assigned` (auto lors de l'affectation) → `in_progress` ↔ `pending` → `resolved` (soumission technicien, `pending_validation`) → `closed` (validation admin) ou retour `in_progress` (refus admin avec motif).

### Fonctionnalités P1 & P2

- **Dashboard personnalisé par rôle** : KPI adaptés, file de validations en attente (admin), graphiques par statut (6 états), priorité et catégorie, tickets récents.
- **Recherche, filtres & tri** : recherche texte (`#ID`, titre, description, localisation, équipement), filtres combinables et tri (`created_at`, `updated_at`, `priority`, `status`, `id`).
- **Commentaires & historique** : fil d'échanges et timeline complète des actions et changements d'état.
- **Notifications internes** : compteur de notifications non lues dans la barre supérieure, marquage individuel ou global (aucun e-mail externe).
- **Profil utilisateur** : consultation/édition (`fullName`, `department`, `phone`, `location`) et changement de mot de passe sécurisé.
- **Localisation & équipement** : métadonnées d'infrastructure associées aux incidents.
- **System Status (admin)** : données temps réel sans valeurs fictives (`APP_VERSION`, `NODE_ENV`, `DEPLOYMENT_ID`, `os.hostname()`, `uptime`, état API & PostgreSQL, latence et résultats des checks `/health` et `/ready`, auto-refresh 5s pour les démonstrations Rolling Update / Rollback Kubernetes).

## Migrations SQL & compatibilité rollback

Les migrations dans `application/db/migrations/` sont incrémentales et non destructives :

1. `001_initial_schema.sql` : tables `users` et `tickets`.
2. `002_service_desk_portal.sql` : colonnes `category` (`DEFAULT 'other'`), `assigned_to` (nullable) et tables `ticket_comments`, `ticket_history`, `activity_logs`.
3. `003_roles_workflow_notifications.sql` : extension des rôles (`technician`) et statuts (`assigned`, `pending`), colonnes profil (`is_active`, `department`, `phone`, `location`, `updated_at`), champs de validation de résolution (`resolution_*`), `location`/`equipment` sur les tickets, et table `notifications`.

> **Compatibilité Rollback** : toutes les nouvelles colonnes sont nullables ou dotées de valeurs par défaut sûres ; aucune donnée existante n'est supprimée. Les requêtes `INSERT`/`SELECT` des versions précédentes restent valides en cas de rollback Kubernetes. (Note : si un rollback revient vers une ancienne image applicative alors que des comptes `technician` ou des statuts `assigned`/`pending` existent en base, ces lignes restent lisibles mais la logique métier spécifique aux techniciens n'est active qu'avec la version courante.)

## Installation & Exécution

```bash
cd application
cp .env.example .env
# Renseigner DATABASE_URL, JWT_SECRET, DEMO_ADMIN_PASSWORD, DEMO_TECH_PASSWORD, DEMO_USER_PASSWORD
npm ci
npm run db:migrate
npm run db:seed
npm run build
npm start
```

Comptes de démonstration (`npm run db:seed`) :

- **Administrateurs** : `admin@kubesoc.local`, `ops-admin@kubesoc.local` (`DEMO_ADMIN_PASSWORD`)
- **Techniciens** : `tech@kubesoc.local`, `tech2@kubesoc.local` (`DEMO_TECH_PASSWORD` ou `DEMO_USER_PASSWORD` par défaut)
- **Utilisateurs** : `alice@kubesoc.local`, `bob@kubesoc.local` (`DEMO_USER_PASSWORD`)

## Endpoints principaux

- **DevOps (contrats préservés)** : `GET /health`, `GET /ready`, `GET /version`
- **Authentification** : `POST /login`, `POST /logout`, `GET /api/auth/me`
- **Tickets & Workflow** :
  - `GET /api/tickets` (`?status=&priority=&category=&assignedTo=&resolutionStatus=&scope=&search=&sortBy=&sortDir=`)
  - `POST /api/tickets` (`{ title, description, category?, location?, equipment? }`)
  - `GET /api/tickets/:id` (`{ ticket, comments, history }`)
  - `PATCH /api/tickets/:id` (édition contrôlée selon le rôle et le statut)
  - `DELETE /api/tickets/:id` (admin uniquement)
  - `POST /api/tickets/:id/comments`
  - `POST /api/tickets/:id/resolution` (technicien assigné / admin)
  - `POST /api/tickets/:id/resolution/review` (admin : `{ decision: "approve" | "reject", reviewNote? }`)
- **Dashboard, Supervision & Audit** :
  - `GET /api/dashboard/stats`
  - `GET /api/system/status` (admin)
  - `GET /api/activity-logs` (admin)
- **Utilisateurs, Profil & Notifications** :
  - `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id`, `GET /api/users/assignees`, `GET /api/users/technicians`, `GET /api/users/admins` (admin)
  - `GET /api/profile`, `PATCH /api/profile`
  - `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `POST /api/notifications/read-all`

## Tests

Depuis `application/` :

```bash
npm run build
npm run test:unit
npm run test:integration
npm run test:smoke
```

Contre PostgreSQL réel et instance en direct :

```bash
TEST_DATABASE_URL="postgres://user:pass@localhost:5432/it_service_desk_test" npm run test:integration
SMOKE_BASE_URL="http://localhost:3000" SMOKE_EMAIL="admin@kubesoc.local" SMOKE_PASSWORD="$DEMO_ADMIN_PASSWORD" npm run test:smoke
```
