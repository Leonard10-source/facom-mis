# Plan complet de mise en production — FACOM MIS

**Version :** 1.0  
**Date :** 15 juillet 2026  
**Auteur :** Audit Senior Full Stack / DevSecOps  
**Projet :** FACOM MIS (Management Information System)  
**Chemin :** `c:\wamp64\www\facom-mis`

---

## Résumé exécutif

| Élément | Valeur |
|---------|--------|
| **Objectif** | Passer d'un MVP riche à une plateforme sécurisée, performante, maintenable et opérable |
| **Charge cible** | 500+ utilisateurs simultanés |
| **Stack actuelle** | Laravel 11 · React 19 · MySQL · WAMP |
| **Stack cible** | Laravel 11 · React 19 · MySQL 8 · Redis · Nginx · PHP-FPM · HTTPS |
| **Note actuelle** | 42 / 100 |
| **Note cible** | ≥ 80 / 100 |
| **Verdict actuel** | ❌ Mise en production interdite |
| **Verdict cible** | ✅ Prêt pour la production |
| **Durée estimée** | 10 à 14 semaines |
| **Effort estimé** | 400 à 500 heures |

### Écart de stack (audit initial)

Le cahier des charges mentionnait Django + DRF, mais le code audité est :

| Couche | Stack réelle |
|--------|--------------|
| Backend | Laravel 11 (PHP 8.2+) |
| Frontend | React 19 + Vite |
| Base | MySQL (`facom-mis`) |
| Auth | Sessions Laravel + CSRF (pas JWT/Sanctum) |
| API | REST sous `/api` et `/api/v1` dans `routes/web.php` |

---

## 0. Principes directeurs

| Principe | Application |
|----------|-------------|
| **Sécurité d'abord** | Aucun déploiement sans correction des vulnérabilités critiques |
| **Modular monolith** | Découper sans microservices prématurés |
| **Defense in depth** | RBAC + Policies + scopes + validation + audit |
| **Infrastructure as Code** | Docker, CI/CD, config versionnée |
| **Tests comme garde-fou** | RBAC, IDOR, auth, régression avant chaque release |
| **Observabilité** | Logs, métriques, alertes, healthchecks |
| **Documentation opérationnelle** | Runbook, backup, incident, onboarding |

---

## 1. Architecture cible de production

```
                    ┌─────────────────────────────────────┐
                    │           Cloud / VPS / On-prem      │
                    │  ┌─────────┐    ┌──────────────┐   │
  Internet ────────►│  │  Nginx  │───►│  PHP-FPM 8.2 │   │
  (HTTPS/TLS)       │  │ (TLS)   │    │  Laravel 11  │   │
                    │  └────┬────┘    └──────┬───────┘   │
                    │       │                 │           │
                    │  ┌────▼────┐    ┌──────▼───────┐   │
                    │  │  Vite   │    │   MySQL 8    │   │
                    │  │  build  │    │  (primary)   │   │
                    │  │ (static)│    └──────────────┘   │
                    │  └─────────┘    ┌──────────────┐   │
                    │                 │    Redis     │   │
                    │                 │ cache/queue  │   │
                    │                 └──────────────┘   │
                    │  ┌─────────────────────────────┐   │
                    │  │ Monitoring: logs, Sentry,   │   │
                    │  │ uptime, backups automatisés │   │
                    │  └─────────────────────────────┘   │
                    └─────────────────────────────────────┘
```

### Structure applicative cible

```
app/
├── Http/
│   ├── Controllers/
│   │   ├── Api/V1/
│   │   │   ├── DashboardController.php
│   │   │   ├── FinanceController.php
│   │   │   ├── HrController.php
│   │   │   ├── BeneficiaryController.php
│   │   │   ├── ProjectController.php
│   │   │   ├── MealController.php
│   │   │   ├── DocumentController.php
│   │   │   ├── TrainingController.php
│   │   │   ├── AssetController.php
│   │   │   ├── AuditController.php
│   │   │   └── ... (1 contrôleur / domaine)
│   │   ├── AuthController.php          (ex-FacomApiController auth)
│   │   └── AdminController.php         (users, permissions, locations)
│   ├── Middleware/
│   │   ├── SecurityHeaders.php
│   │   └── EnsureMenuPermission.php
│   ├── Requests/                       (Form Requests par action)
│   └── Resources/                      (API Resources JSON)
├── Policies/                           (1 policy par modèle sensible)
├── Services/
│   ├── ExportService.php
│   ├── AuditService.php
│   ├── FileStorageService.php
│   └── DashboardService.php
└── Support/
    └── AuthorizesMenuAccess.php        (trait RBAC centralisé)

resources/js/
├── api/                                (client HTTP, hooks)
├── components/                         (UI réutilisable)
├── modules/                            (hr/, finance/, beneficiaries/…)
├── hooks/                              (useAuth, usePermissions)
├── routes.jsx                          (react-router-dom)
└── App.jsx                             (< 200 lignes)
```

---

## 2. Feuille de route par phases

| Phase | Nom | Durée | Dépendance |
|-------|-----|-------|------------|
| **0** | Préparation et baseline | 3 jours | — |
| **1** | Sécurité critique P0 | 10 jours | Phase 0 |
| **2** | Tests et validation RBAC | 10 jours | Phase 1 |
| **3** | Refactoring backend | 14 jours | Phase 2 |
| **4** | Refactoring frontend | 14 jours | Phase 2 (parallèle Phase 3) |
| **5** | Performance et base de données | 10 jours | Phase 3 |
| **6** | DevOps et infrastructure | 14 jours | Phase 3 (parallèle) |
| **7** | Documentation et conformité | 5 jours | Phase 5-6 |
| **8** | UAT et Go-Live | 7 jours | Phase 7 |

**Durée totale :** 10 à 14 semaines calendaires

---

## PHASE 0 — Préparation et baseline (3 jours)

**Objectif :** figer l'état actuel, versionner, établir les critères de validation.

### Tâches

| ID | Tâche | Fichiers / actions | Livrable | Effort |
|----|-------|-------------------|----------|--------|
| 0.1 | Initialiser Git | Racine projet | `.git/`, `.gitignore` vérifié | 2h |
| 0.2 | Créer branches | `main`, `develop`, `release/*` | Workflow Git documenté | 1h |
| 0.3 | Snapshot baseline | Tag `v0.9.0-mvp` | Point de restauration | 1h |
| 0.4 | Inventaire secrets | `.env`, `DatabaseSeeder.php`, `app.jsx` | Liste secrets à retirer | 2h |
| 0.5 | Matrice RBAC documentée | `DatabaseSeeder.php`, `User.php` | Table rôles × menus × actions | 4h |
| 0.6 | Environnements cibles | — | `local`, `staging`, `production` | 2h |
| 0.7 | Definition of Done production | — | Checklist go-live (section 12) | 4h |

### Critères d'acceptation Phase 0

- [ ] Code versionné sur Git
- [ ] Aucun secret en dur dans le dépôt (audit `grep`)
- [ ] Document `docs/RBAC-MATRIX.md` créé
- [ ] Environnement staging identifié (VPS ou VM)

---

## PHASE 1 — Sécurité critique P0 (10 jours)

**Objectif :** éliminer toutes les vulnérabilités **bloquantes** avant tout autre travail.

### 1.1 Authentification et sessions

| ID | Correctif | Fichiers | Détail technique | Effort |
|----|-----------|----------|------------------|--------|
| 1.1.1 | Rate limiting login | `routes/web.php` L10 | `throttle:5,1` sur `/api/login` | 1h |
| 1.1.2 | Rate limiting contact public | `routes/web.php` L41 | `throttle:10,1` sur `/api/public/contact` | 1h |
| 1.1.3 | Politique mot de passe forte | `FacomApiController.php`, Form Request | Min 12 chars, complexité, `Password::defaults()` | 4h |
| 1.1.4 | Verrouillage compte après N échecs | `FacomApiController.php` | Compteur `failed_login_attempts` + lock temporaire | 6h |
| 1.1.5 | Session sécurisée prod | `.env.production.example` | `SESSION_ENCRYPT=true`, `SESSION_SECURE_COOKIE=true`, `SESSION_SAME_SITE=strict`, `SESSION_LIFETIME=30` | 2h |
| 1.1.6 | Régénération session (déjà OK) | `FacomApiController.php` | Vérifier + test | 1h |
| 1.1.7 | Retirer credentials frontend | `resources/js/app.jsx` L271, L309 | Email/password vides, supprimer `<small>` | 1h |
| 1.1.8 | Seed sécurisé | `DatabaseSeeder.php` L75-82 | `env('FACOM_ADMIN_PASSWORD')` ou `Str::password(16)` ; désactiver seed auto en prod | 2h |
| 1.1.9 | Forcer changement MDP admin 1ère connexion | Migration + `User` model | `must_change_password` boolean | 6h |

### 1.2 Contrôle d'accès (RBAC / IDOR)

| ID | Correctif | Fichiers | Détail | Effort |
|----|-----------|----------|--------|--------|
| 1.2.1 | Trait RBAC centralisé | `app/Support/AuthorizesMenuAccess.php` | Extraire `authorizeMenu()` des 2 contrôleurs | 4h |
| 1.2.2 | Dashboard protégé | `MvpApiController.php` L88 | `authorizeMenu($request, 'dashboard', 'read')` + menu seed | 2h |
| 1.2.3 | Export avec `can_export` | `MvpApiController.php` L658 | Remplacer `'read'` par `'export'` | 2h |
| 1.2.4 | Mobile sync protégé | `MvpApiController.php` | `authorizeMenu('mobile')` sur pull/push | 2h |
| 1.2.5 | Policies Laravel | `app/Policies/*.php` | Policy par modèle sensible (20+ modèles) | 3j |
| 1.2.6 | Scoped route bindings | `AppServiceProvider.php` ou middleware | Vérifier `visibleFor` sur toutes routes `{model}` | 2j |
| 1.2.7 | IDOR endpoints imbriqués | `MvpApiController.php` | feedback, workflow, notifications, communication | 2j |

**Endpoints IDOR prioritaires à corriger :**

```
POST /api/v1/feedback/cases/{feedback}/assign
POST /api/v1/feedback/cases/{feedback}/resolve
POST /api/v1/notifications/alerts/{alert}/acknowledge
POST /api/v1/workflow/requests/{approvalRequest}/decide
POST /api/v1/workflow/definitions/{definition}/steps
POST /api/v1/notifications/rules/{rule}/recipients
POST /api/v1/communication/recipients/{recipient}/acknowledge
POST /api/v1/communication/announcements/{announcement}/acknowledge
```

**Pattern de correction standard :**

```php
// Dans chaque méthode avec {model}
abort_unless(
    $model->newQuery()->visibleFor($request->user())->whereKey($model->id)->exists(),
    403,
    'Acces refuse a cette ressource.'
);
```

### 1.3 Fichiers et uploads

| ID | Correctif | Fichiers | Détail | Effort |
|----|-----------|----------|--------|--------|
| 1.3.1 | Supprimer bypass `file_path` | `MvpApiController.php` L197 | `file` obligatoire, pas de chemin client | 2h |
| 1.3.2 | Disque privé pour docs sensibles | `config/filesystems.php`, contrôleurs upload | `local` ou S3 privé, pas `public` | 1j |
| 1.3.3 | Service centralisé upload | `app/Services/FileStorageService.php` | Validation MIME, taille, scan, nom UUID | 1j |
| 1.3.4 | Endpoint download authentifié | Nouveau contrôleur | Stream fichier via auth, pas URL directe `/storage/` | 1j |
| 1.3.5 | Audit tous uploads | `MvpApiController.php` (lignes ~204, 545, 2166, 3068) | Uniformiser via `FileStorageService` | 1j |

### 1.4 Mass assignment et intégrité audit

| ID | Correctif | Fichiers | Détail | Effort |
|----|-----------|----------|--------|--------|
| 1.4.1 | Retirer `created_by`/`updated_by` de `$fillable` | ~70 modèles dans `app/Models/` | Ex. `Beneficiary.php` L34-35 | 4h |
| 1.4.2 | Renforcer `HasGovernance` | `app/Models/Concerns/HasGovernance.php` | `$guarded = ['created_by', 'updated_by']` | 2h |
| 1.4.3 | Valider `mobilePush` records | `MvpApiController.php` L3181 | Schema validation strict par type | 4h |

### 1.5 Headers et configuration production

| ID | Correctif | Fichiers | Détail | Effort |
|----|-----------|----------|--------|--------|
| 1.5.1 | Middleware SecurityHeaders | `app/Http/Middleware/SecurityHeaders.php`, `bootstrap/app.php` | HSTS, X-Frame-Options, CSP, nosniff | 4h |
| 1.5.2 | `.env.production.example` | Nouveau fichier | `APP_DEBUG=false`, `LOG_LEVEL=warning`, cookies secure | 2h |
| 1.5.3 | Réactiver advisories Composer | `composer.json` | Retirer `"block": false` ; audit `composer audit` | 2h |
| 1.5.4 | CORS explicite (si API externe) | `config/cors.php` | Whitelist domaines FACOM uniquement | 2h |

### Critères d'acceptation Phase 1

- [ ] Scan OWASP ZAP baseline : 0 critique, 0 élevé
- [ ] Tests manuels IDOR : accès inter-localisation → 403
- [ ] Login : 6e tentative → 429
- [ ] Aucun mot de passe en dur dans code ou seed prod
- [ ] Fichiers sensibles non accessibles via URL publique
- [ ] `APP_DEBUG=false` validé en staging

---

## PHASE 2 — Tests et validation RBAC (10 jours)

**Objectif :** garantir que les correctifs sécurité ne régressent pas.

### 2.1 Infrastructure de tests

| ID | Tâche | Fichiers | Détail | Effort |
|----|-------|----------|--------|--------|
| 2.1.1 | Activer `RefreshDatabase` | `tests/TestCase.php`, `phpunit.xml` | SQLite in-memory ou MySQL test dédié | 4h |
| 2.1.2 | Factories modèles clés | `database/factories/` | User, Location, Beneficiary, Project, Employee… | 2j |
| 2.1.3 | Seeders de test | `database/seeders/TestSeeder.php` | 2 localisations, 4 rôles, permissions minimales | 1j |
| 2.1.4 | Helpers test RBAC | `tests/Support/RbacTestCase.php` | `actingAsRole('Viewer')`, `actingAsLocation('Site B')` | 4h |

### 2.2 Suite de tests sécurité (obligatoire)

| ID | Test | Fichier cible | Scénario | Effort |
|----|------|---------------|----------|--------|
| 2.2.1 | Auth guest | `tests/Feature/AuthTest.php` | GET `/api/v1/dashboard` sans auth → 401 | 2h |
| 2.2.2 | RBAC Viewer POST | `tests/Feature/RbacTest.php` | Viewer POST bénéficiaire → 403 | 4h |
| 2.2.3 | RBAC export | `tests/Feature/RbacTest.php` | Viewer GET export → 403 | 2h |
| 2.2.4 | IDOR inter-site | `tests/Feature/IdorTest.php` | Agent site A → ressource site B → 403 | 1j |
| 2.2.5 | Dashboard RBAC | `tests/Feature/DashboardTest.php` | User sans permission dashboard → 403 | 2h |
| 2.2.6 | Upload malveillant | `tests/Feature/UploadSecurityTest.php` | `file_path` arbitraire → 422 | 4h |
| 2.2.7 | Rate limit login | `tests/Feature/AuthTest.php` | 6 POST login → 429 | 2h |
| 2.2.8 | Mass assignment audit | `tests/Feature/GovernanceTest.php` | POST avec `created_by` forgé → ignoré | 4h |
| 2.2.9 | Permissions sync | `tests/Feature/PermissionsTest.php` | Transaction, rollback si erreur | 4h |
| 2.2.10 | Mobile sans permission | `tests/Feature/MobileTest.php` | Pull sans menu mobile → 403 | 2h |

### 2.3 Couverture minimale cible

| Domaine | Tests actuels | Cible |
|---------|---------------|-------|
| Auth / RBAC | 0 | **25+** |
| IDOR | 0 | **15+** |
| Modules métier (happy path) | ~33 | **60+** |
| Uploads | 0 | **5+** |
| **Total** | ~34 | **≥ 100** |

### Critères d'acceptation Phase 2

- [ ] `php artisan test` : 100% pass, ≥ 100 tests
- [ ] Couverture RBAC : tous rôles × actions critiques testés
- [ ] CI exécute les tests à chaque push (préparation Phase 6)

---

## PHASE 3 — Refactoring backend (14 jours)

**Objectif :** sortir du God Controller, appliquer SOLID, préparer la scalabilité.

### 3.1 Découpage `MvpApiController.php` (~4 081 lignes)

| Nouveau contrôleur | Méthodes migrées | Priorité |
|--------------------|------------------|----------|
| `DashboardController` | dashboard, programSummary, exports globaux | P1 |
| `BeneficiaryController` | beneficiaries, documents, interventions | P1 |
| `ProjectController` | projects, activities, milestones | P1 |
| `MealController` | indicators, targets, achievements, surveys | P1 |
| `FinanceController` | budgets, expenses, cash journal | P1 |
| `HrController` | employees, leaves, contracts, payroll | P1 |
| `DocumentController` | folders, documents, validations | P2 |
| `TrainingController` | sessions, participants, certificates | P2 |
| `AssetController` | assets, assignments, maintenances | P2 |
| `LogisticsController` | warehouses, stock | P2 |
| `PartnershipController` | partners, agreements | P3 |
| `GisController` | layers, features | P3 |
| `AuditController` | audit summary, incidents, access reviews | P2 |
| `RiskController` | risks, compliance | P3 |
| `ProcurementController` | suppliers, purchase requests | P3 |
| `WorkflowController` | definitions, requests, decisions | P2 |
| `NotificationController` | rules, alerts, deliveries | P3 |
| `CommunicationController` | groups, messages, announcements | P3 |
| `FeedbackController` | channels, cases, resolutions | P3 |
| `PortalController` | public portal, contact | P2 |
| `MobileController` | devices, sync pull/push | P3 |
| `ExecutiveController` | BI snapshots, exports | P3 |

### 3.2 Services à extraire

| Service | Responsabilité | Extrait de |
|---------|----------------|------------|
| `ExportService` | PDF, Excel, CSV, configs module | `MvpApiController` (~800 lignes) |
| `DashboardService` | Agrégations KPI, cache | `dashboard()` |
| `AuditService` | `AuditLog::record()` centralisé | Contrôleurs |
| `FileStorageService` | Upload, download, validation | Contrôleurs upload |
| `PermissionService` | `canAccess()`, sync permissions | `FacomApiController` |
| `OfflineSyncService` | mobile pull/push | `MvpApiController` |

### 3.3 Form Requests (validation)

Créer `app/Http/Requests/` — **1 Request par action POST/PUT** :

```
StoreBeneficiaryRequest.php
UpdateBeneficiaryRequest.php
StoreExpenseRequest.php
StoreEmployeeRequest.php
... (~80 fichiers)
```

### 3.4 API Resources (réponses JSON)

```
app/Http/Resources/
├── BeneficiaryResource.php
├── ProjectResource.php
├── EmployeeResource.php
└── ...
```

### 3.5 Routes restructurées

```php
// routes/api.php (nouveau)
Route::prefix('api/v1')->middleware(['auth', 'throttle:api'])->group(function () {
    Route::get('/dashboard', [DashboardController::class, 'index']);
    Route::apiResource('beneficiaries', BeneficiaryController::class);
    // ...
});
```

### 3.6 Pagination universelle

Remplacer tous les `listLimit()->get()` par :

```php
return BeneficiaryResource::collection(
    Beneficiary::query()
        ->visibleFor($request->user())
        ->with(['location', 'household'])
        ->latest()
        ->paginate($request->integer('per_page', 25))
);
```

**Fichiers impactés :** toutes méthodes `*Summary()` et listes dans les contrôleurs.

### Critères d'acceptation Phase 3

- [ ] `MvpApiController.php` supprimé ou < 200 lignes (délégation)
- [ ] Aucun contrôleur > 500 lignes
- [ ] 100% endpoints liste paginés (`page`, `per_page`, `total`)
- [ ] Form Requests sur toutes écritures
- [ ] Tests existants toujours verts

---

## PHASE 4 — Refactoring frontend (14 jours, parallèle Phase 3)

**Objectif :** SPA maintenable, routée, résiliente, performante.

### 4.1 Découpage `app.jsx` (5 010 lignes)

```
resources/js/
├── main.jsx
├── App.jsx                          (< 150 lignes)
├── routes.jsx                       (react-router-dom)
├── api/
│   ├── client.js                    (api, apiForm, CSRF retry)
│   ├── endpoints.js
│   └── hooks/
│       ├── useApi.js
│       ├── useAuth.js
│       └── usePermissions.js
├── components/
│   ├── ui/                          (Button, Modal, Table, Toast, Alert)
│   ├── layout/                      (Shell, Sidebar, Topbar)
│   └── shared/                      (AdvancedFilters, ExportButton)
├── modules/
│   ├── auth/Login.jsx
│   ├── dashboard/DashboardPage.jsx
│   ├── admin/                       (Users, Permissions, Locations, Settings)
│   ├── beneficiaries/
│   ├── projects/
│   ├── meal/
│   ├── finance/
│   ├── hr/                          (HrPanel, EmployeeTable — déjà avancé)
│   ├── documents/
│   ├── training/
│   ├── assets/
│   └── ...                          (1 dossier / menu)
├── hooks/
│   ├── useInactivityGuard.js
│   └── usePagination.js
└── utils/
    ├── permissions.js               (can())
    └── formatters.js
```

### 4.2 Routing URL (react-router-dom déjà installé)

| Route | Composant |
|-------|-----------|
| `/login` | `Login` |
| `/dashboard` | `DashboardPage` |
| `/modules/:menuKey` | `ModulePage` |
| `/modules/:menuKey/:section` | `ModuleSectionPage` |
| `/admin/users` | `UsersAdmin` |
| `/admin/permissions` | `PermissionsAdmin` |
| `/admin/locations` | `LocationsAdmin` |
| `/profile` | `ProfilePage` |

### 4.3 Gestion d'erreurs globale

| Composant | Rôle |
|-----------|------|
| `ErrorBoundary` | Crash React → écran fallback |
| `ToastProvider` | Succès/erreur sur tous submits |
| `api/client.js` | Intercepteur erreurs 401/403/422/500 |
| Loading states | `disabled` + spinner sur tous boutons submit |

### 4.4 Performance frontend

| Tâche | Fichier | Détail |
|-------|---------|--------|
| Code splitting | `vite.config.js` | `manualChunks` : vendor, router, modules |
| Lazy loading | `routes.jsx` | `React.lazy(() => import('./modules/hr/...'))` |
| Plugin React | `vite.config.js` | `@vitejs/plugin-react` |
| Pagination serveur | Modules listes | Remplacer `filterRecords()` client |
| Memoization | Panels lourds | `React.memo`, `useCallback` sur HrPanel, etc. |
| AbortController | `useApi.js` | Annulation requêtes au changement module |

### 4.5 Qualité frontend

| Outil | Config |
|-------|--------|
| ESLint | `eslint.config.js` + `react-hooks`, `jsx-a11y` |
| Prettier | `.prettierrc` |
| Vitest | Tests `api/client`, `can()`, `Login` |
| TypeScript (optionnel P2) | Migration progressive `api/`, `hooks/` |

### 4.6 Accessibilité

- Modales : `role="dialog"`, `aria-modal`, focus trap
- Sidebar : `aria-current`, `aria-expanded`
- Formulaires : `htmlFor`/`id`, annonces erreurs `aria-live`
- Skip link navigation

### Critères d'acceptation Phase 4

- [ ] `app.jsx` supprimé, aucun fichier > 800 lignes
- [ ] Navigation URL fonctionnelle (back/forward, deep links)
- [ ] 100% formulaires avec feedback erreur utilisateur
- [ ] `npm run build` : ≥ 3 chunks, bundle initial < 500 Ko gzip
- [ ] Vitest : ≥ 20 tests frontend

---

## PHASE 5 — Performance et base de données (10 jours)

### 5.1 Base de données

| ID | Tâche | Détail | Effort |
|----|-------|--------|--------|
| 5.1.1 | Audit requêtes lentes | `EXPLAIN` sur dashboard, hrSummary, financeSummary | 1j |
| 5.1.2 | Index complémentaires | Migration nouvelle | Colonnes filtrées fréquemment | 1j |
| 5.1.3 | ENUM/CHECK statuts critiques | Migration | `workflow_status`, `consent_status`, `decision` | 2j |
| 5.1.4 | FK `sessions.user_id` | Migration | Intégrité sessions | 2h |
| 5.1.5 | Table `roles` normalisée | Migration + seed | Remplacer chaînes libres `User.role` | 1j |
| 5.1.6 | Partitionnement audit logs (optionnel) | Migration | Si volume > 1M lignes | 2j |
| 5.1.7 | Connection pooling | `config/database.php` | `PDO::ATTR_PERSISTENT` ou ProxySQL | 4h |

### 5.2 Cache et queues

| ID | Tâche | Config | Effort |
|----|-------|--------|--------|
| 5.2.1 | Redis en production | `.env` : `CACHE_STORE=redis`, `QUEUE_CONNECTION=redis`, `SESSION_DRIVER=redis` | 4h |
| 5.2.2 | Cache dashboard | `DashboardService` | TTL 5 min par `location_id` | 4h |
| 5.2.3 | Cache permissions | `PermissionService` | TTL 15 min par user | 4h |
| 5.2.4 | Jobs async exports | `ExportJob` | Exports lourds en queue | 1j |
| 5.2.5 | Jobs async notifications | `NotificationJob` | Envoi email/SMS différé | 1j |

### 5.3 Optimisations backend

| ID | Tâche | Impact |
|----|-------|--------|
| 5.3.1 | Éliminer N+1 | `with()` systématique, Laravel Debugbar en dev |
| 5.3.2 | Dashboard SQL unique | Remplacer 8 clones par 1-2 requêtes agrégées |
| 5.3.3 | Streaming exports | `StreamedResponse` au lieu de charger 1000 rows |
| 5.3.4 | Compression gzip | Nginx `gzip on` |
| 5.3.5 | OPcache PHP | `opcache.enable=1`, `memory_consumption=256` |
| 5.3.6 | Response cache HTTP | Headers `Cache-Control` sur assets statiques |

### 5.4 Tests de charge

| Scénario | Outil | Cible |
|----------|-------|-------|
| 50 users, login + dashboard | k6 | p95 < 2s |
| 100 users, listes paginées | k6 | p95 < 3s |
| 500 users, mix lecture/écriture | k6 | p95 < 5s, 0% erreur |
| 1000 users, stress | k6 | Identifier point de rupture |

**Scripts k6 à créer :** `tests/load/login.js`, `dashboard.js`, `beneficiaries.js`

### Critères d'acceptation Phase 5

- [ ] 500 users k6 : < 1% erreurs, p95 < 5s
- [ ] Dashboard cache hit > 80% en charge
- [ ] Aucune requête > 2s en conditions normales
- [ ] Redis opérationnel en staging

---

## PHASE 6 — DevOps et infrastructure (14 jours)

### 6.1 Conteneurisation

**Fichiers à créer :**

```
docker/
├── Dockerfile.app          # PHP 8.2-FPM + extensions
├── Dockerfile.nginx        # Nginx + TLS
├── docker-compose.yml      # app, nginx, mysql, redis
├── docker-compose.prod.yml # Overrides production
└── .dockerignore
```

**`docker-compose.yml` (staging) :**

```yaml
services:
  app:
    build: { context: ., dockerfile: docker/Dockerfile.app }
    volumes: [./:/var/www/html]
    depends_on: [mysql, redis]
  nginx:
    image: nginx:alpine
    ports: ["443:443"]
    volumes: [./docker/nginx.conf:/etc/nginx/conf.d/default.conf]
  mysql:
    image: mysql:8.0
    environment: { MYSQL_DATABASE: facom-mis }
  redis:
    image: redis:7-alpine
  queue:
    command: php artisan queue:work --sleep=3
  scheduler:
    command: php artisan schedule:work
```

### 6.2 CI/CD (GitHub Actions)

**Fichier :** `.github/workflows/ci.yml`

```yaml
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Setup PHP 8.2
      - run: composer install
      - run: php artisan test
      - run: composer audit
  frontend:
    steps:
      - run: npm ci && npm run build && npm run test
  security:
    steps:
      - run: # OWASP dependency check
  deploy-staging:
    if: branch == 'develop'
    needs: [test, frontend]
    # SSH deploy ou Docker pull
```

### 6.3 Nginx production

**Fichier :** `docker/nginx.conf`

- TLS 1.2+ (Let's Encrypt / certificat institutionnel)
- `client_max_body_size 12M`
- Rate limit zone : `limit_req_zone`
- Headers proxy vers PHP-FPM
- Static assets cache 1 an
- Bloquer accès `.env`, `.git`

### 6.4 Backup et disaster recovery

| Élément | Fréquence | Rétention | Outil |
|---------|-----------|-----------|-------|
| MySQL full | Quotidien 02h00 | 30 jours | `mysqldump` + chiffrement |
| MySQL incremental | Horaire (optionnel) | 7 jours | binlog |
| `storage/app` (uploads) | Quotidien | 30 jours | `rsync` / S3 sync |
| Config `.env` | À chaque changement | Versionné chiffré | Vault / coffre |

**Script :** `scripts/backup.sh` + cron + test restauration mensuel documenté.

### 6.5 Monitoring et observabilité

| Outil | Rôle |
|-------|------|
| **Sentry** | Erreurs PHP + JS en production |
| **Laravel Telescope** | Debug staging uniquement |
| **Uptime Kuma / Pingdom** | Healthcheck `/up` |
| **Prometheus + Grafana** (optionnel) | CPU, RAM, MySQL, Redis |
| **Logs** | `LOG_CHANNEL=daily`, rotation 14 jours, agrégation (Papertrail/ELK) |

**Alertes obligatoires :**

- API down > 2 min
- Erreur 5xx > 10/min
- Disque > 85%
- Backup échoué
- Queue bloquée > 100 jobs

### 6.6 Secrets management

| Secret | Stockage |
|--------|----------|
| `APP_KEY` | `.env` prod, jamais en Git |
| `DB_PASSWORD` | `.env` / Vault |
| `FACOM_ADMIN_PASSWORD` | Injecté au 1er deploy uniquement |
| Clés S3/backup | Variables CI chiffrées |

### Critères d'acceptation Phase 6

- [ ] `docker-compose up` démarre stack complète en local
- [ ] CI : pipeline vert sur `main`
- [ ] Staging accessible en HTTPS
- [ ] Backup testé : restauration < 1h documentée
- [ ] Sentry reçoit erreurs test
- [ ] Runbook opérationnel rédigé

---

## PHASE 7 — Documentation et conformité (5 jours)

### 7.1 Documentation à produire

| Document | Contenu |
|----------|---------|
| `README.md` | Installation, prérequis, commandes, architecture |
| `docs/INSTALLATION.md` | WAMP local + Docker + production |
| `docs/DEPLOYMENT.md` | Procédure deploy, rollback, migrations |
| `docs/RBAC-MATRIX.md` | Rôles × menus × permissions |
| `docs/API.md` ou OpenAPI | Endpoints, auth, pagination, codes erreur |
| `docs/SECURITY.md` | Politique sécurité, signalement incident |
| `docs/BACKUP-RESTORE.md` | Procédure sauvegarde/restauration |
| `docs/RUNBOOK.md` | Incidents courants, contacts, escalade |
| `docs/CHANGELOG.md` | Historique versions |
| `.env.production.example` | Variables prod commentées |

### 7.2 OpenAPI / Swagger

- Package : `darkaonline/l5-swagger` ou export manuel
- Générer depuis Form Requests + Resources
- Publier sur `/api/documentation` (staging, auth requis)

### 7.3 Conformité ONG / RGPD (données personnelles)

| Exigence | Action |
|----------|--------|
| Consentement bénéficiaires | Déjà partiel (`consent_status`) — renforcer workflow |
| Droit à l'effacement | Endpoint anonymisation bénéficiaire |
| Rétention données | Politique 5 ans, job purge |
| Journal accès données sensibles | AuditLog étendu |
| DPO / responsable | Documenté dans SECURITY.md |

---

## PHASE 8 — UAT et Go-Live (7 jours)

### 8.1 Recette utilisateur (UAT)

| Module | Scénarios | Rôles testés |
|--------|-----------|--------------|
| Auth | Login, logout, timeout 5 min, changement MDP | Tous |
| Utilisateurs | CRUD, lock, permissions | Super Admin, Admin |
| Bénéficiaires | CRUD, documents, consentement | Manager, Agent, Viewer |
| Projets / MEAL | CRUD, indicateurs, réalisations | Manager, Agent |
| Finance | Budgets, dépenses, approbation | Manager, Admin |
| RH | Employés, congés, paie | Manager, Admin |
| Exports | PDF/Excel par module | Manager (export=true) |
| Isolation | Agent site A ne voit pas site B | Agent |
| Mobile | Sync pull/push | Agent (mobile=true) |

### 8.2 Checklist Go-Live (obligatoire)

#### Sécurité

- [ ] 0 vulnérabilité critique OWASP ZAP
- [ ] IDOR testés et corrigés
- [ ] Rate limiting actif
- [ ] HTTPS forcé, HSTS actif
- [ ] `APP_DEBUG=false`
- [ ] Mot de passe admin changé
- [ ] Seed désactivé en prod (`APP_ENV=production`)

#### Performance

- [ ] k6 500 users : < 1% erreurs
- [ ] Redis cache/queue/session actif
- [ ] Pagination sur toutes les listes

#### Opérations

- [ ] Backup automatique testé (restauration OK)
- [ ] Monitoring + alertes configurés
- [ ] Runbook accessible à l'équipe
- [ ] CI/CD pipeline vert
- [ ] Rollback documenté (< 15 min)

#### Qualité

- [ ] ≥ 100 tests backend passent
- [ ] ≥ 20 tests frontend passent
- [ ] Documentation à jour
- [ ] OpenAPI publié

#### Métier

- [ ] UAT signé par responsable FACOM
- [ ] Matrice RBAC validée
- [ ] Données de démo supprimées ou anonymisées

### 8.3 Plan de déploiement production

```
J-7  : Gel code (feature freeze), UAT staging
J-3  : Backup prod (si migration depuis existant)
J-1  : Deploy staging final, tests charge, validation sécu
J-0  : Deploy prod (fenêtre maintenance 2h)
       1. Mode maintenance ON
       2. Backup pre-deploy
       3. git pull / docker pull
       4. composer install --no-dev
       5. npm run build
       6. php artisan migrate --force
       7. php artisan config:cache route:cache view:cache
       8. php artisan storage:link
       9. Restart PHP-FPM, queue workers
       10. Smoke tests automatisés
       11. Mode maintenance OFF
J+1  : Monitoring renforcé, support utilisateurs
J+7  : Bilan post-deploy, correctifs mineurs
```

### 8.4 Verdict final attendu

Après exécution complète du plan :

> ✅ **Prêt pour la production** — avec monitoring actif et procédures opérationnelles.

---

## 3. Matrice de priorisation globale

### 🔴 Critique — Semaines 1-2 (bloquant prod)

| # | Correctif | Phase |
|---|-----------|-------|
| 1 | IDOR + Policies + visibleFor | 1.2 |
| 2 | Dashboard RBAC | 1.2 |
| 3 | Export `can_export` | 1.2 |
| 4 | Upload sécurisé (supprimer file_path) | 1.3 |
| 5 | Rate limiting login/contact | 1.1 |
| 6 | Credentials supprimés (seed + frontend) | 1.1 |
| 7 | Headers sécurité | 1.5 |
| 8 | `APP_DEBUG=false` | 1.5 |
| 9 | Tests RBAC/IDOR/auth | 2.2 |
| 10 | Git + CI basique | 0 + 6.2 |

### 🟠 Majeure — Semaines 3-6

| # | Correctif | Phase |
|---|-----------|-------|
| 11 | Découpage MvpApiController | 3.1 |
| 12 | Découpage app.jsx + routing | 4.1-4.2 |
| 13 | Pagination API | 3.6 |
| 14 | Gestion erreurs frontend | 4.3 |
| 15 | Redis cache/queue | 5.2 |
| 16 | Docker + Nginx + HTTPS | 6.1-6.3 |
| 17 | Backup automatisé | 6.4 |
| 18 | Documentation complète | 7.1 |

### 🟡 Moyenne — Semaines 7-10

| # | Correctif | Phase |
|---|-----------|-------|
| 19 | Form Requests + Services | 3.2-3.3 |
| 20 | Code splitting frontend | 4.4 |
| 21 | ENUM SQL statuts | 5.1 |
| 22 | Tests de charge k6 | 5.4 |
| 23 | Monitoring Sentry | 6.5 |
| 24 | OpenAPI | 7.2 |
| 25 | MFA admin | 1.1 (extension) |

### 🟢 Mineure — Post go-live

| # | Correctif |
|---|-----------|
| 26 | TypeScript progressif |
| 27 | Virtualisation listes |
| 28 | Partitionnement audit logs |
| 29 | Microservices extraction (si justifié) |

---

## 4. Synthèse des anomalies (audit initial)

| Élément | État | Criticité | Impact | Solution |
|---------|------|-----------|--------|----------|
| IDOR ressources imbriquées | ❌ | Critique | Fuite données inter-sites | Policies + `visibleFor` systématique |
| Dashboard sans RBAC | ❌ | Critique | KPIs visibles sans permission | `authorizeMenu` |
| Bypass `file_path` upload | ❌ | Critique | Path traversal | Upload obligatoire |
| Mot de passe seed `password` | ❌ | Critique | Compromission admin | Seed sécurisé + rotation |
| Credentials en dur frontend | ❌ | Critique | Attaque facilitée | Retirer du code |
| God Controller 4081 lignes | ❌ | Critique | Maintenance + sécu | Découpage domaines |
| SPA monolithe 5010 lignes | ❌ | Critique | Perf + maintenance | Modules React |
| Pas de rate limiting | ❌ | Majeure | Brute force login | `throttle:5,1` |
| Export sans `can_export` | ❌ | Majeure | Exfiltration données | Permission export |
| Documents sur disque public | ❌ | Majeure | Accès direct fichiers | Disque `local`/S3 privé |
| Pas de pagination API | ❌ | Majeure | Timeout 100+ users | `paginate()` |
| Pas de CI/CD | ❌ | Majeure | Déploiement risqué | GitHub Actions |
| Pas de backup | ❌ | Majeure | Perte données | Cron MySQL + storage |
| Tests RBAC/IDOR absents | ❌ | Majeure | Régressions sécu | Suite tests P0 |
| Mass assignment audit | ⚠️ | Majeure | Audit trail falsifiable | Retirer `$fillable` |
| Pas de headers sécurité | ⚠️ | Majeure | XSS/clickjacking | Middleware headers |
| `APP_DEBUG=true` en prod | ⚠️ | Majeure | Fuite stack traces | `APP_DEBUG=false` |
| Pas de routing URL React | ⚠️ | Majeure | UX institutionnelle | react-router-dom |
| Erreurs formulaires silencieuses | ⚠️ | Majeure | UX dégradée | try/catch + toasts |
| Bundle non découpé | ⚠️ | Majeure | TTI lent | Code splitting |
| README absent | ⚠️ | Critique | Exploitation impossible | Doc FACOM |

---

## 5. Notes par dimension

| Dimension | Note actuelle /100 | Note cible /100 |
|-----------|-------------------|-----------------|
| Architecture | 42 | 80 |
| Sécurité | 35 | 85 |
| Performance | 40 | 75 |
| Qualité du code | 38 | 75 |
| UX/UI | 55 | 70 |
| API REST | 48 | 80 |
| Base de données | 60 | 80 |
| DevOps | 18 | 75 |
| Documentation | 12 | 70 |
| **GLOBALE** | **42** | **≥ 80** |

---

## 6. Estimation ressources

| Rôle | Charge | Période |
|------|--------|---------|
| Dev Backend Senior | 100% | 10 semaines |
| Dev Frontend Senior | 100% | 8 semaines (à partir S3) |
| DevOps / Sécurité | 50% | 6 semaines |
| QA / Testeur | 50% | 4 semaines (S7-S10) |
| Responsable métier FACOM | 25% | UAT S9-S10 |

**Budget temps total estimé :** ~**400 à 500 heures** de développement.

---

## 7. Risques du plan

| Risque | Probabilité | Impact | Mitigation |
|--------|-------------|--------|------------|
| Régression lors découpage contrôleur | Élevée | Élevé | Tests avant/après, feature flags |
| Délai sous-estimé IDOR (20+ modèles) | Moyenne | Élevé | Pattern Policy générique réutilisable |
| Résistance utilisateurs (changement URL) | Faible | Moyen | Formation, documentation |
| Charge réelle > 500 users | Moyenne | Élevé | k6 avant go-live, scaling horizontal Nginx |
| Perte données sans backup | Faible | Critique | Backup J-1 obligatoire, test restauration |

---

## 8. Jalons (milestones)

| Jalon | Semaine | Critère de succès |
|-------|---------|-------------------|
| **M1 — Sécurisé** | S2 | 0 critique OWASP, tests RBAC/IDOR verts |
| **M2 — Testable** | S4 | ≥ 100 tests, CI verte |
| **M3 — Maintenable** | S6 | God files éliminés, pagination active |
| **M4 — Déployable** | S8 | Docker, HTTPS, backup, monitoring |
| **M5 — Performant** | S9 | k6 500 users OK |
| **M6 — Production** | S10-12 | UAT signé, go-live |

---

## 9. Correctifs prioritaires — extraits de code

### C1 — Rate limiting login

**Fichier :** `routes/web.php`

```php
Route::post('/login', [FacomApiController::class, 'login'])
    ->middleware('throttle:5,1');
```

### C2 — Dashboard protégé

**Fichier :** `MvpApiController.php`

```php
public function dashboard(Request $request): JsonResponse
{
    $this->authorizeMenu($request, 'dashboard', 'read');
    // ... reste inchangé
}
```

### C3 — Supprimer bypass `file_path`

```php
$data = $request->validate([
    'document_type' => ['required', 'string', 'max:100'],
    'file' => ['required', 'file', 'max:10240', 'mimes:jpg,jpeg,png,pdf,doc,docx'],
    'validation_status' => ['required', Rule::in(['pending', 'validated', 'rejected'])],
]);

$file = $request->file('file');
$data['file_path'] = $file->store(
    'beneficiary-documents/'.$beneficiary->id,
    'local'
);
$data['original_name'] = $file->getClientOriginalName();
```

### C4 — Policy IDOR (pattern générique)

```php
public function view(User $user, Model $resource): bool
{
    if ($user->isGlobalAdmin()) return true;
    if (!method_exists($resource, 'scopeVisibleFor')) return false;
    return $resource->newQuery()
        ->visibleFor($user)
        ->whereKey($resource->getKey())
        ->exists();
}
```

### C5 — Retirer credentials frontend

```jsx
const [form, setForm] = useState({ email: '', password: '' });
// Supprimer la ligne <small>Compte initial : ...</small>
```

### C6 — Export avec permission `export`

```php
$this->authorizeMenu($request, $moduleKey, 'export');
```

### C7 — Headers sécurité

```php
// bootstrap/app.php
->withMiddleware(function (Middleware $middleware) {
    $middleware->append(\App\Http\Middleware\SecurityHeaders::class);
})
```

### C8 — Seed sécurisé

```php
User::query()->updateOrCreate(['email' => 'superadmin@facom.org'], [
    'name' => 'Super Admin FACOM',
    'password' => env('FACOM_ADMIN_PASSWORD', Str::password(16)),
    // ...
]);
```

---

## 10. Prochaine action recommandée

Commencer immédiatement par **Phase 0 + Phase 1.1 à 1.3** (sécurité critique).

**Ordre d'exécution — 1ère semaine :**

1. Git init + tag baseline
2. Rate limiting login/contact
3. Retirer credentials frontend + seed
4. Dashboard RBAC + export `can_export`
5. Supprimer bypass `file_path`
6. Trait `AuthorizesMenuAccess`
7. Premiers tests auth + RBAC

---

## Historique du document

| Version | Date | Auteur | Modifications |
|---------|------|--------|---------------|
| 1.0 | 15/07/2026 | Audit Senior Full Stack / DevSecOps | Création initiale |

---

*Document généré à partir de l'audit complet FACOM MIS — Laravel 11 + React 19 + MySQL.*
