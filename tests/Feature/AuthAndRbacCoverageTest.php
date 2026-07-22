<?php

namespace Tests\Feature;

use App\Models\Location;
use App\Models\User;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class AuthAndRbacCoverageTest extends TestCase
{
    #[DataProvider('authenticatedRouteProvider')]
    public function test_guest_cannot_access_authenticated_api_routes(string $method, string $uri): void
    {
        $this->json($method, $uri, $this->payloadFor($uri))
            ->assertUnauthorized();
    }

    #[DataProvider('readProtectedRouteProvider')]
    public function test_user_without_permissions_cannot_read_protected_modules(string $method, string $uri): void
    {
        $user = $this->makeUserWithoutPermissions();

        $this->actingAs($user)
            ->json($method, $uri, $this->payloadFor($uri))
            ->assertForbidden();
    }

    public static function authenticatedRouteProvider(): array
    {
        return [
            'logout' => ['POST', '/api/logout'],
            'profile update' => ['PUT', '/api/profile'],
            'locations list' => ['GET', '/api/locations'],
            'users list' => ['GET', '/api/users'],
            'menus list' => ['GET', '/api/menus'],
            'audit logs' => ['GET', '/api/audit-logs'],
            'dashboard' => ['GET', '/api/v1/dashboard'],
            'program summary' => ['GET', '/api/v1/reports/program-summary'],
            'program export' => ['GET', '/api/v1/reports/program-summary/export.csv'],
            'hr summary' => ['GET', '/api/v1/hr/summary'],
            'finance summary' => ['GET', '/api/v1/finance/summary'],
            'documents summary' => ['GET', '/api/v1/documents/summary'],
            'training summary' => ['GET', '/api/v1/training/summary'],
            'assets summary' => ['GET', '/api/v1/assets/summary'],
            'risks summary' => ['GET', '/api/v1/risks/summary'],
            'procurement summary' => ['GET', '/api/v1/procurement/summary'],
            'executive summary' => ['GET', '/api/v1/executive/summary'],
            'portal summary' => ['GET', '/api/v1/portal/summary'],
            'mobile summary' => ['GET', '/api/v1/mobile/summary'],
            'notifications summary' => ['GET', '/api/v1/notifications/summary'],
            'workflow summary' => ['GET', '/api/v1/workflow/summary'],
            'communication summary' => ['GET', '/api/v1/communication/summary'],
            'feedback summary' => ['GET', '/api/v1/feedback/summary'],
            'beneficiaries list' => ['GET', '/api/v1/beneficiaries'],
            'projects list' => ['GET', '/api/v1/projects'],
            'meal indicators' => ['GET', '/api/v1/meal/indicators'],
            'module export' => ['GET', '/api/v1/exports/hr/excel'],
            'mobile pull' => ['POST', '/api/v1/mobile/pull'],
            'mobile push' => ['POST', '/api/v1/mobile/push'],
        ];
    }

    public static function readProtectedRouteProvider(): array
    {
        return [
            'settings locations' => ['GET', '/api/locations'],
            'settings users' => ['GET', '/api/users'],
            'settings menus' => ['GET', '/api/menus'],
            'audit logs' => ['GET', '/api/audit-logs'],
            'dashboard' => ['GET', '/api/v1/dashboard'],
            'program summary' => ['GET', '/api/v1/reports/program-summary'],
            'program csv export' => ['GET', '/api/v1/reports/program-summary/export.csv'],
            'hr summary' => ['GET', '/api/v1/hr/summary'],
            'finance summary' => ['GET', '/api/v1/finance/summary'],
            'logistics summary' => ['GET', '/api/v1/logistics/summary'],
            'partnerships summary' => ['GET', '/api/v1/partnerships/summary'],
            'gis summary' => ['GET', '/api/v1/gis/summary'],
            'documents summary' => ['GET', '/api/v1/documents/summary'],
            'training summary' => ['GET', '/api/v1/training/summary'],
            'assets summary' => ['GET', '/api/v1/assets/summary'],
            'risks summary' => ['GET', '/api/v1/risks/summary'],
            'procurement summary' => ['GET', '/api/v1/procurement/summary'],
            'executive summary' => ['GET', '/api/v1/executive/summary'],
            'portal summary' => ['GET', '/api/v1/portal/summary'],
            'mobile summary' => ['GET', '/api/v1/mobile/summary'],
            'notifications summary' => ['GET', '/api/v1/notifications/summary'],
            'workflow summary' => ['GET', '/api/v1/workflow/summary'],
            'communication summary' => ['GET', '/api/v1/communication/summary'],
            'feedback summary' => ['GET', '/api/v1/feedback/summary'],
            'beneficiaries list' => ['GET', '/api/v1/beneficiaries'],
            'projects list' => ['GET', '/api/v1/projects'],
            'meal indicators' => ['GET', '/api/v1/meal/indicators'],
            'module export' => ['GET', '/api/v1/exports/hr/excel'],
            'executive csv export' => ['GET', '/api/v1/executive/export.csv'],
            'mobile pull' => ['POST', '/api/v1/mobile/pull'],
        ];
    }

    private function payloadFor(string $uri): array
    {
        if ($uri === '/api/v1/mobile/push') {
            return [
                'module_key' => 'projects',
                'records' => [
                    [
                        'type' => 'project',
                        'payload' => ['title' => 'Offline draft'],
                    ],
                ],
            ];
        }

        return [];
    }

    private function makeUserWithoutPermissions(): User
    {
        return User::query()->create([
            'name' => 'No Permission '.uniqid(),
            'email' => 'no-permission-'.uniqid().'@example.org',
            'password' => 'StrongPassword!123',
            'role' => 'No Access',
            'location_id' => Location::query()->firstOrFail()->id,
            'is_active' => true,
        ]);
    }
}
