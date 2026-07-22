<?php

namespace Database\Seeders;

use App\Models\Location;
use App\Models\Menu;
use App\Models\Permission;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;
use RuntimeException;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $headOffice = Location::query()->firstOrCreate(
            ['code' => 'HQ-KIN'],
            [
                'name' => 'Siege Kinshasa',
                'country' => 'RDC',
                'city' => 'Kinshasa',
                'description' => 'Bureau central FACOM.',
            ],
        );

        Location::query()->firstOrCreate(
            ['code' => 'NORD-KIVU'],
            [
                'name' => 'Nord-Kivu',
                'country' => 'RDC',
                'city' => 'Goma',
                'description' => 'Zone operationnelle Est.',
            ],
        );

        Location::query()->firstOrCreate(
            ['code' => 'SUD-KIVU'],
            [
                'name' => 'Sud-Kivu',
                'country' => 'RDC',
                'city' => 'Bukavu',
                'description' => 'Zone operationnelle Sud-Est.',
            ],
        );

        $menus = [
            ['key' => 'dashboard', 'name' => 'Tableau de bord', 'description' => 'Indicateurs cles, syntheses et activite recente.', 'color' => 'blue', 'sort_order' => 0],
            ['key' => 'settings', 'name' => 'Parametres', 'description' => 'Utilisateurs, localisations et privileges CRUD.', 'color' => 'blue', 'sort_order' => 1],
            ['key' => 'hr', 'name' => 'RH', 'description' => 'Employes, contrats, presences, conges et documents RH.', 'color' => 'green', 'sort_order' => 2],
            ['key' => 'projects', 'name' => 'Gestion des projets humanitaires', 'description' => 'Cycle projet, bailleurs, budgets, activites et validations.', 'color' => 'blue', 'sort_order' => 3],
            ['key' => 'meal', 'name' => 'MEAL', 'description' => 'Suivi, evaluation, redevabilite, apprentissage et indicateurs.', 'color' => 'green', 'sort_order' => 4],
            ['key' => 'beneficiaries', 'name' => 'Gestion des beneficiaires', 'description' => 'Menages, vulnerabilites, consentements et assistance.', 'color' => 'red', 'sort_order' => 5],
            ['key' => 'finance', 'name' => 'Gestion financiere', 'description' => 'Budgets, depenses, execution budgetaire et pieces justificatives.', 'color' => 'green', 'sort_order' => 6],
            ['key' => 'documents', 'name' => 'Documents et GED', 'description' => 'Classement, stockage, validation et consultation documentaire.', 'color' => 'blue', 'sort_order' => 7],
            ['key' => 'training', 'name' => 'Formations', 'description' => 'Sessions, participants, presences et attestations.', 'color' => 'green', 'sort_order' => 8],
            ['key' => 'assets', 'name' => 'Actifs et immobilisations', 'description' => 'Inventaire, affectations, maintenance et valeur des actifs.', 'color' => 'blue', 'sort_order' => 9],
            ['key' => 'risks', 'name' => 'Risques et conformite', 'description' => 'Registre des risques, mitigations, controles et conformite.', 'color' => 'red', 'sort_order' => 10],
            ['key' => 'procurement', 'name' => 'Achats et procurement', 'description' => 'Demandes achat, fournisseurs, commandes et validations.', 'color' => 'blue', 'sort_order' => 11],
            ['key' => 'executive', 'name' => 'Executive et BI', 'description' => 'Tableaux de bord, indicateurs cles, snapshots et exports.', 'color' => 'green', 'sort_order' => 12],
            ['key' => 'portal', 'name' => 'Portail public', 'description' => 'Pages publiques, actualites, publications et demandes de contact.', 'color' => 'blue', 'sort_order' => 13],
            ['key' => 'mobile', 'name' => 'Mobile et offline', 'description' => 'Appareils, paquets offline, synchronisation et conflits.', 'color' => 'green', 'sort_order' => 14],
            ['key' => 'notifications', 'name' => 'Notifications et alertes', 'description' => 'Regles, destinataires, alertes critiques et journal envoi.', 'color' => 'red', 'sort_order' => 15],
            ['key' => 'workflow', 'name' => 'Workflow et validations', 'description' => 'Circuits approbation, etapes, demandes et decisions.', 'color' => 'blue', 'sort_order' => 16],
            ['key' => 'communication', 'name' => 'Communication interne', 'description' => 'Groupes, messages, annonces et accuses de lecture.', 'color' => 'green', 'sort_order' => 17],
            ['key' => 'feedback', 'name' => 'Plaintes et feedback', 'description' => 'Reclamations, canaux, confidentialite, assignations et resolution.', 'color' => 'red', 'sort_order' => 18],
            ['key' => 'logistics', 'name' => 'Logistique et stock', 'description' => 'Entrepots, articles, mouvements et alertes de stock.', 'color' => 'blue', 'sort_order' => 19],
            ['key' => 'partnerships', 'name' => 'Diplomatique et partenariats', 'description' => 'Partenaires, conventions, contacts et engagements.', 'color' => 'blue', 'sort_order' => 20],
            ['key' => 'gis', 'name' => 'SIG', 'description' => 'Zones, coordonnees, couches geographiques et cartographie.', 'color' => 'green', 'sort_order' => 21],
            ['key' => 'audit', 'name' => 'Securite systeme', 'description' => 'Incidents, verrouillage des comptes, journaux et actions sensibles.', 'color' => 'red', 'sort_order' => 22],
        ];

        foreach ($menus as $menu) {
            Menu::query()->updateOrCreate(['key' => $menu['key']], $menu);
        }

        $adminPassword = env('FACOM_ADMIN_PASSWORD');

        if (app()->isProduction() && blank($adminPassword)) {
            throw new RuntimeException('FACOM_ADMIN_PASSWORD doit etre defini pour executer le seed en production.');
        }

        $admin = User::query()->firstOrCreate(
            ['email' => 'superadmin@facom.org'],
            [
                'name' => 'Super Admin FACOM',
                'password' => $adminPassword ?: Str::password(16),
                'role' => 'Super Admin',
                'location_id' => $headOffice->id,
                'job_title' => 'Administrateur Systeme',
                'is_active' => true,
            ],
        );

        // Ne jamais ecraser le mot de passe d'un Super Admin deja existant.
        if (! $admin->wasRecentlyCreated) {
            $admin->forceFill([
                'name' => 'Super Admin FACOM',
                'role' => 'Super Admin',
                'location_id' => $admin->location_id ?: $headOffice->id,
                'job_title' => $admin->job_title ?: 'Administrateur Systeme',
                'is_active' => true,
            ])->save();
        }

        $roleMatrix = [
            'Admin' => ['create' => true, 'read' => true, 'update' => true, 'delete' => true, 'approve' => true, 'export' => true],
            'Manager' => ['create' => true, 'read' => true, 'update' => true, 'delete' => false, 'approve' => true, 'export' => true],
            'Agent' => ['create' => true, 'read' => true, 'update' => true, 'delete' => false, 'approve' => false, 'export' => false],
            'Viewer' => ['create' => false, 'read' => true, 'update' => false, 'delete' => false, 'approve' => false, 'export' => false],
        ];

        foreach ($roleMatrix as $role => $abilities) {
            foreach (Menu::query()->get() as $menu) {
                Permission::query()->updateOrCreate(
                    ['role' => $role, 'menu_id' => $menu->id, 'user_id' => null],
                    [
                        'can_create' => $abilities['create'],
                        'can_read' => $abilities['read'],
                        'can_update' => $abilities['update'],
                        'can_delete' => $abilities['delete'],
                        'can_approve' => $abilities['approve'],
                        'can_export' => $abilities['export'],
                    ],
                );
            }
        }

        foreach ([
            ['code' => 'FEMME-CHEF-MENAGE', 'name' => 'Femme cheffe de menage'],
            ['code' => 'ENFANT-VULNERABLE', 'name' => 'Enfant vulnerable'],
            ['code' => 'HANDICAP', 'name' => 'Personne vivant avec handicap'],
            ['code' => 'DEPLACE', 'name' => 'Personne deplacee interne'],
            ['code' => 'SURVIVANT-VBG', 'name' => 'Survivant(e) VBG'],
        ] as $category) {
            DB::table('vulnerability_categories')->updateOrInsert(
                ['code' => $category['code']],
                [...$category, 'description' => $category['name'], 'created_at' => now(), 'updated_at' => now()],
            );
        }

        DB::table('donors')->updateOrInsert(
            ['name' => 'FACOM Fonds institutionnel'],
            ['type' => 'Institutionnel', 'country' => 'RDC', 'notes' => 'Bailleur de demonstration MVP.', 'created_at' => now(), 'updated_at' => now()],
        );

        DB::table('partners')->updateOrInsert(
            ['name' => 'Partenaire communautaire pilote'],
            ['type' => 'Organisation locale', 'location_id' => $headOffice->id, 'contact_name' => 'Point focal communautaire', 'created_at' => now(), 'updated_at' => now()],
        );
    }
}
