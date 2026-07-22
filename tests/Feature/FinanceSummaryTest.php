<?php

namespace Tests\Feature;

use App\Models\Project;
use App\Models\User;
use Tests\TestCase;

class FinanceSummaryTest extends TestCase
{
    public function test_super_admin_can_view_finance_summary(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();

        $this->actingAs($user)
            ->getJson('/api/v1/finance/summary')
            ->assertOk()
            ->assertJsonStructure([
                'budgets',
                'expenses',
                'alerts',
                'summary' => [
                    'planned_budget',
                    'revised_budget',
                    'expenses_usd',
                    'execution_rate',
                    'pending_expenses',
                    'cash_balance_usd',
                ],
                'statistics' => [
                    'pending_expenses',
                    'budgets_total',
                ],
            ]);
    }

    public function test_super_admin_can_manage_budgets_expenses_cash_and_approvals(): void
    {
        $user = User::query()->where('email', 'superadmin@facom.org')->firstOrFail();
        $suffix = now()->format('His');

        $projectId = Project::query()->visibleFor($user)->value('id');
        if (! $projectId) {
            $projectId = $this->actingAs($user)
                ->postJson('/api/v1/projects', [
                    'title' => 'Projet Finance '.$suffix,
                    'objective' => 'Couverture test finance ONG',
                    'planned_budget' => 10000,
                    'currency' => 'USD',
                    'status' => 'active',
                    'workflow_status' => 'draft',
                    'starts_at' => now()->toDateString(),
                    'ends_at' => now()->addYear()->toDateString(),
                ])
                ->assertCreated()
                ->json('project.id');
        }

        $budgetId = $this->actingAs($user)
            ->postJson('/api/v1/finance/budgets', [
                'project_id' => $projectId,
                'title' => 'Budget operationnel '.$suffix,
                'currency' => 'USD',
                'planned_amount' => 5000,
                'status' => 'active',
            ])
            ->assertCreated()
            ->json('budget.id');

        $this->actingAs($user)
            ->postJson("/api/v1/finance/budgets/{$budgetId}/lines", [
                'code' => 'L1-'.$suffix,
                'label' => 'Personnel',
                'category' => 'HR',
                'planned_amount' => 2000,
            ])
            ->assertCreated();

        $this->actingAs($user)
            ->getJson('/api/v1/finance/budgets?search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $budgetId]);

        $expenseId = $this->actingAs($user)
            ->postJson('/api/v1/finance/expenses', [
                'project_id' => $projectId,
                'budget_id' => $budgetId,
                'expense_date' => now()->toDateString(),
                'description' => 'Achat fournitures '.$suffix,
                'amount' => 150,
                'currency' => 'USD',
                'vendor' => 'Fournisseur Test',
                'workflow_status' => 'submitted',
            ])
            ->assertCreated()
            ->assertJsonPath('expense.workflow_status', 'submitted')
            ->json('expense.id');

        $this->actingAs($user)
            ->getJson('/api/v1/finance/expenses?workflow_status=submitted&search='.$suffix)
            ->assertOk()
            ->assertJsonFragment(['id' => $expenseId]);

        $this->actingAs($user)
            ->postJson("/api/v1/finance/expenses/{$expenseId}/approve")
            ->assertOk()
            ->assertJsonPath('expense.workflow_status', 'approved');

        $this->actingAs($user)
            ->postJson('/api/v1/finance/cash-journal', [
                'project_id' => $projectId,
                'entry_date' => now()->toDateString(),
                'cashbox' => 'Caisse terrain',
                'entry_type' => 'out',
                'description' => 'Avance terrain '.$suffix,
                'amount' => 80,
                'currency' => 'USD',
                'payment_method' => 'cash',
                'status' => 'posted',
            ])
            ->assertCreated();

        $this->actingAs($user)
            ->getJson('/api/v1/finance/cash-journal?search='.$suffix)
            ->assertOk()
            ->assertJsonStructure(['cash_journal', 'pagination']);

        $this->actingAs($user)
            ->get('/api/v1/exports/finance-expenses/excel')
            ->assertOk();
    }
}
