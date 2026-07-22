# Matrice RBAC — FACOM MIS

Version baseline issue du seeder applicatif.

## Roles

| Role | Portee | Description |
| --- | --- | --- |
| Super Admin | Globale | Acces complet a tous les menus et toutes les actions. |
| Admin | Globale | Administration et operations completes hors privileges Super Admin specifiques. |
| Manager | Localisation | Creation, lecture, mise a jour, approbation et export, sans suppression. |
| Agent | Localisation | Creation, lecture et mise a jour, sans suppression, approbation ni export. |
| Viewer | Localisation | Lecture seule. |

## Permissions Par Defaut

| Role | Create | Read | Update | Delete | Approve | Export |
| --- | --- | --- | --- | --- | --- | --- |
| Super Admin | Oui | Oui | Oui | Oui | Oui | Oui |
| Admin | Oui | Oui | Oui | Oui | Oui | Oui |
| Manager | Oui | Oui | Oui | Non | Oui | Oui |
| Agent | Oui | Oui | Oui | Non | Non | Non |
| Viewer | Non | Oui | Non | Non | Non | Non |

## Menus Couverts

Les permissions ci-dessus sont appliquees aux menus suivants lors du seed:

| Key | Nom |
| --- | --- |
| dashboard | Tableau de bord |
| settings | Parametres |
| hr | RH |
| projects | Gestion des projets humanitaires |
| meal | MEAL |
| beneficiaries | Gestion des beneficiaires |
| finance | Gestion financiere |
| documents | Documents et GED |
| training | Formations |
| assets | Actifs et immobilisations |
| risks | Risques et conformite |
| procurement | Achats et procurement |
| executive | Executive et BI |
| portal | Portail public |
| mobile | Mobile et offline |
| notifications | Notifications et alertes |
| workflow | Workflow et validations |
| communication | Communication interne |
| feedback | Plaintes et feedback |
| logistics | Logistique et stock |
| partnerships | Diplomatique et partenariats |
| gis | SIG |
| audit | Securite systeme |

## Regles D'Isolation

- Les roles non globaux sont limites a leur `location_id`.
- Les exports requierent explicitement la permission `export`.
- Les endpoints de lecture/ecriture critiques doivent combiner RBAC menu et verification `visibleFor()` ou controle de localisation.
- Les documents sensibles sont servis via endpoints authentifies et disque prive.
