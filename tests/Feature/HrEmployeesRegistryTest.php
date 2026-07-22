<?php

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\User;
use Tests\TestCase;

class HrEmployeesRegistryTest extends TestCase
{
    public function test_employees_index_supports_server_pagination_and_search(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = uniqid();

        Employee::query()->create([
            'location_id' => $user->location_id,
            'employee_code' => 'EMP-REG-'.$suffix,
            'first_name' => 'Registry',
            'last_name' => 'Pilot'.$suffix,
            'email' => 'registry.'.$suffix.'@facom.org',
            'job_title' => 'Agent terrain',
            'department' => 'Operations',
            'status' => 'active',
        ]);

        $this->actingAs($user)
            ->getJson('/api/v1/hr/employees?per_page=10&search='.$suffix)
            ->assertOk()
            ->assertJsonPath('pagination.per_page', 10)
            ->assertJsonFragment(['employee_code' => 'EMP-REG-'.$suffix])
            ->assertJsonStructure([
                'employees',
                'pagination' => ['page', 'last_page', 'per_page', 'total'],
            ]);
    }

    public function test_employees_index_filters_by_status(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/hr/employees?status=active&per_page=5')
            ->assertOk()
            ->assertJsonStructure(['employees', 'pagination']);
    }
}
