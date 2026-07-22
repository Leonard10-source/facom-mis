<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Budget;
use App\Models\CashJournalEntry;
use App\Models\Expense;
use App\Models\Project;
use App\Support\AuthorizesMenuAccess;
use App\Support\AssertsVisibleRelations;
use App\Support\PaginatesLists;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class FinanceController extends Controller
{
    use AuthorizesMenuAccess;
    use AssertsVisibleRelations;
    use PaginatesLists;

    public function summary(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'finance', 'read');

        $budgetQuery = Budget::query()->visibleFor($request->user());
        $expenseQuery = Expense::query()->visibleFor($request->user());
        $budgetPlannedTotal = (float) (clone $budgetQuery)->sum('planned_amount');
        $budgetRevisedTotal = (float) (clone $budgetQuery)->sum('revised_amount');
        $expenseTotal = (float) (clone $expenseQuery)->sum('amount_usd');
        $pendingExpenses = (clone $expenseQuery)->where('workflow_status', 'submitted')->count();
        $budgets = (clone $budgetQuery)->with('project', 'lines')->latest()->limit($this->listLimit($request))->get();
        $expenses = (clone $expenseQuery)->with('project', 'budget')->latest()->limit($this->listLimit($request))->get();
        $cashJournal = CashJournalEntry::query()->with('project', 'location')->visibleFor($request->user())->latest('entry_date')->latest()->limit($this->listLimit($request, 200, 500))->get();
        $cashInUsd = (float) $cashJournal->where('entry_type', 'in')->sum('amount_usd');
        $cashOutUsd = (float) $cashJournal->where('entry_type', 'out')->sum('amount_usd');
        $cashAdjustmentUsd = (float) $cashJournal->where('entry_type', 'adjustment')->sum('amount_usd');
        $expensesByProject = $expenses
            ->groupBy('project_id')
            ->map(fn ($items) => [
                'project' => $items->first()?->project?->title ?? 'Sans projet',
                'total' => round((float) $items->sum('amount_usd'), 2),
                'count' => $items->count(),
            ])
            ->sortByDesc('total')
            ->values()
            ->take(8);
        $expensesByMonth = $expenses
            ->groupBy(fn (Expense $expense) => optional($expense->expense_date)->format('Y-m') ?? 'Non date')
            ->map(fn ($items, $month) => [
                'month' => $month,
                'total' => round((float) $items->sum('amount_usd'), 2),
                'count' => $items->count(),
            ])
            ->sortBy('month')
            ->values();
        $alerts = $budgets
            ->map(function (Budget $budget) use ($expenses) {
                $spent = (float) $expenses->where('budget_id', $budget->id)->sum('amount_usd');
                $limit = (float) $budget->revised_amount;

                return [
                    'budget_id' => $budget->id,
                    'budget' => $budget->title,
                    'spent' => round($spent, 2),
                    'limit' => round($limit, 2),
                    'rate' => $limit > 0 ? round(($spent / $limit) * 100, 1) : 0,
                    'level' => $limit > 0 && $spent > $limit ? 'critical' : ($limit > 0 && $spent >= $limit * 0.8 ? 'warning' : 'normal'),
                ];
            })
            ->filter(fn (array $alert) => $alert['level'] !== 'normal')
            ->values();

        return response()->json([
            'budgets' => $budgets,
            'expenses' => $expenses,
            'cash_journal' => $cashJournal,
            'alerts' => $alerts,
            'summary' => [
                'planned_budget' => round($budgetPlannedTotal, 2),
                'revised_budget' => round($budgetRevisedTotal, 2),
                'expenses_usd' => round($expenseTotal, 2),
                'cash_in_usd' => round($cashInUsd, 2),
                'cash_out_usd' => round($cashOutUsd, 2),
                'cash_balance_usd' => round($cashInUsd - $cashOutUsd + $cashAdjustmentUsd, 2),
                'execution_rate' => $budgetRevisedTotal > 0
                    ? round(($expenseTotal / $budgetRevisedTotal) * 100, 1)
                    : 0,
                'pending_expenses' => $pendingExpenses,
            ],
            'statistics' => [
                'expenses_by_project' => $expensesByProject,
                'expenses_by_month' => $expensesByMonth,
                'expenses_count' => (clone $expenseQuery)->count(),
                'average_expense_usd' => $expenses->count() > 0 ? round((float) $expenses->avg('amount_usd'), 2) : 0,
                'cash_movements_count' => (clone CashJournalEntry::query()->visibleFor($request->user()))->count(),
                'budget_absorption_gap' => round($budgetRevisedTotal - $expenseTotal, 2),
                'pending_expenses' => (clone $expenseQuery)->with('project', 'budget')->where('workflow_status', 'submitted')->latest()->limit(12)->get(),
                'budgets_total' => (clone $budgetQuery)->count(),
            ],
        ]);
    }

    public function indexBudgets(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'finance', 'read');

        $query = Budget::query()
            ->with('project', 'location', 'lines')
            ->withCount('lines', 'expenses')
            ->visibleFor($request->user());

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['code', 'title', 'currency', 'status', 'workflow_status'],
            ['created_at', 'planned_amount', 'revised_amount', 'status', 'title'],
            'created_at',
        );

        $budgets = $query->paginate($this->listLimit($request));

        return response()->json([
            'budgets' => $budgets->items(),
            'pagination' => $this->paginationMeta($budgets),
            'meta' => $this->paginationMeta($budgets),
        ]);
    }

    public function showBudget(Request $request, Budget $budget): JsonResponse
    {
        $this->authorizeBudget($request, $budget, 'read');

        return response()->json([
            'budget' => $budget->load('project', 'location', 'lines', 'expenses'),
        ]);
    }

    public function indexExpenses(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'finance', 'read');

        $query = Expense::query()
            ->with('project', 'budget')
            ->visibleFor($request->user());

        if ($status = $request->query('workflow_status') ?: $request->query('status')) {
            if (in_array($status, ['draft', 'submitted', 'approved', 'rejected'], true)) {
                $query->where('workflow_status', $status);
            } else {
                $query->where('status', $status);
            }
        }

        if ($budgetId = $request->query('budget_id')) {
            $query->where('budget_id', $budgetId);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['reference', 'description', 'vendor', 'currency', 'workflow_status', 'status'],
            ['created_at', 'expense_date', 'amount_usd', 'amount', 'workflow_status'],
            'expense_date',
        );

        $expenses = $query->paginate($this->listLimit($request));

        return response()->json([
            'expenses' => $expenses->items(),
            'pagination' => $this->paginationMeta($expenses),
            'meta' => $this->paginationMeta($expenses),
        ]);
    }

    public function indexCashJournal(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'finance', 'read');

        $query = CashJournalEntry::query()
            ->with('project', 'location')
            ->visibleFor($request->user());

        if ($entryType = $request->query('entry_type')) {
            $query->where('entry_type', $entryType);
        }

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $this->applyListFilters(
            $query,
            $request,
            ['reference', 'cashbox', 'description', 'category', 'counterparty', 'currency'],
            ['created_at', 'entry_date', 'amount_usd', 'amount', 'status'],
            'entry_date',
        );

        $entries = $query->paginate($this->listLimit($request));

        return response()->json([
            'cash_journal' => $entries->items(),
            'pagination' => $this->paginationMeta($entries),
            'meta' => $this->paginationMeta($entries),
        ]);
    }

    public function storeBudget(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'finance', 'create');

        $data = $request->validate([
            'project_id' => ['required', 'exists:projects,id'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'code' => ['nullable', 'string', 'max:80', 'unique:budgets,code'],
            'title' => ['required', 'string', 'max:220'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'planned_amount' => ['required', 'numeric', 'min:0'],
            'revised_amount' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', Rule::in(['draft', 'active'])],
            'workflow_status' => ['nullable', Rule::in(['draft', 'submitted'])],
        ]);

        $project = $this->assertVisibleProject($request->user(), (int) $data['project_id']);
        $data['code'] = blank($data['code'] ?? null) ? 'BUD-'.now()->format('Ymd').'-'.Str::upper(Str::random(4)) : $data['code'];
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $project->location_id) : $request->user()->location_id;
        $data['revised_amount'] = $data['revised_amount'] ?? $data['planned_amount'];
        $data = $this->constrainStatus($data, 'status', 'draft', ['draft', 'active']);
        $data = $this->constrainWorkflowStatus($data);

        $budget = Budget::query()->create($data);
        AuditLog::record($request, 'budget.create', $budget);

        return response()->json(['budget' => $budget->load('project')], 201);
    }

    public function storeBudgetLine(Request $request, Budget $budget): JsonResponse
    {
        $this->authorizeBudget($request, $budget, 'update');

        $data = $request->validate([
            'code' => ['required', 'string', 'max:80'],
            'label' => ['required', 'string', 'max:220'],
            'category' => ['nullable', 'string', 'max:120'],
            'planned_amount' => ['required', 'numeric', 'min:0'],
            'revised_amount' => ['nullable', 'numeric', 'min:0'],
        ]);

        $data['revised_amount'] = $data['revised_amount'] ?? $data['planned_amount'];
        $line = $budget->lines()->create($data);

        AuditLog::record($request, 'budget_line.create', $line);

        return response()->json(['line' => $line], 201);
    }

    public function storeExpense(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'finance', 'create');

        $data = $request->validate([
            'project_id' => ['required', 'exists:projects,id'],
            'budget_id' => ['nullable', 'exists:budgets,id'],
            'budget_line_id' => ['nullable', 'exists:budget_lines,id'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'expense_date' => ['required', 'date'],
            'reference' => ['nullable', 'string', 'max:100', 'unique:expenses,reference'],
            'description' => ['required', 'string', 'max:255'],
            'amount' => ['required', 'numeric', 'min:0'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'exchange_rate' => ['nullable', 'numeric', 'min:0.000001'],
            'vendor' => ['nullable', 'string', 'max:180'],
            'receipt' => ['nullable', 'file', 'max:10240', 'mimes:jpg,jpeg,png,pdf'],
        ]);

        $project = $this->assertVisibleProject($request->user(), (int) $data['project_id']);
        $budget = $this->assertVisibleBudget($request->user(), isset($data['budget_id']) ? (int) $data['budget_id'] : null);

        if ($budget && (int) $budget->project_id !== (int) $data['project_id']) {
            abort(422, 'Le budget ne correspond pas au projet selectionne.');
        }

        if (! blank($data['budget_line_id'] ?? null)) {
            abort_unless(
                $budget && $budget->lines()->whereKey($data['budget_line_id'])->exists(),
                422,
                'La ligne budgetaire n est pas rattachee au budget autorise.',
            );
        }

        $data['reference'] = blank($data['reference'] ?? null) ? 'EXP-'.now()->format('Ymd').'-'.Str::upper(Str::random(5)) : $data['reference'];
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $project->location_id) : $request->user()->location_id;
        $data['exchange_rate'] = $data['exchange_rate'] ?? 1;
        $data['amount_usd'] = $data['currency'] === 'USD' ? $data['amount'] : round($data['amount'] / $data['exchange_rate'], 2);
        $data['status'] = 'draft';
        $requestedWorkflow = $request->input('workflow_status');
        $data['workflow_status'] = in_array($requestedWorkflow, ['draft', 'submitted'], true) ? $requestedWorkflow : 'draft';

        if ($request->hasFile('receipt')) {
            $data['receipt_path'] = $request->file('receipt')->store('finance-receipts', 'local');
        }

        unset($data['receipt']);

        $expense = Expense::query()->create($data);
        AuditLog::record($request, 'expense.create', $expense);

        return response()->json(['expense' => $expense->load('project', 'budget')], 201);
    }

    public function storeCashJournalEntry(Request $request): JsonResponse
    {
        $this->authorizeMenu($request, 'finance', 'create');

        $data = $request->validate([
            'project_id' => ['nullable', 'exists:projects,id'],
            'location_id' => ['nullable', 'exists:locations,id'],
            'entry_date' => ['required', 'date', 'before_or_equal:today'],
            'reference' => ['nullable', 'string', 'max:100', 'unique:cash_journal_entries,reference'],
            'cashbox' => ['required', 'string', 'max:120'],
            'entry_type' => ['required', Rule::in(['in', 'out', 'transfer', 'adjustment'])],
            'category' => ['nullable', 'string', 'max:120'],
            'description' => ['required', 'string', 'max:255'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'currency' => ['required', Rule::in(['USD', 'CDF'])],
            'exchange_rate' => ['nullable', 'numeric', 'min:0.000001'],
            'payment_method' => ['required', Rule::in(['cash', 'bank', 'mobile_money', 'cheque', 'other'])],
            'counterparty' => ['nullable', 'string', 'max:180'],
            'status' => ['required', Rule::in(['draft', 'posted', 'void'])],
            'notes' => ['nullable', 'string'],
        ]);

        if (! blank($data['project_id'] ?? null)) {
            Project::query()->visibleFor($request->user())->findOrFail($data['project_id']);
        }

        $data['reference'] = blank($data['reference'] ?? null) ? 'CASH-'.now()->format('Ymd').'-'.Str::upper(Str::random(5)) : $data['reference'];
        $data['location_id'] = $request->user()->isGlobalAdmin() ? ($data['location_id'] ?? $request->user()->location_id) : $request->user()->location_id;
        $data['exchange_rate'] = $data['exchange_rate'] ?? 1;
        $data['amount_usd'] = $data['currency'] === 'USD' ? $data['amount'] : round($data['amount'] / $data['exchange_rate'], 2);

        $entry = CashJournalEntry::query()->create($data);
        AuditLog::record($request, 'cash_journal.create', $entry);

        return response()->json(['entry' => $entry->load('project', 'location')], 201);
    }

    public function approveExpense(Request $request, Expense $expense): JsonResponse
    {
        $this->authorizeExpenseApproval($request, $expense);

        $expense->update([
            'status' => 'posted',
            'workflow_status' => 'approved',
        ]);

        AuditLog::record($request, 'expense.approve', $expense);

        return response()->json(['expense' => $expense->load('project', 'budget')]);
    }

    public function rejectExpense(Request $request, Expense $expense): JsonResponse
    {
        $this->authorizeExpenseApproval($request, $expense);

        $expense->update([
            'status' => 'draft',
            'workflow_status' => 'rejected',
        ]);

        AuditLog::record($request, 'expense.reject', $expense);

        return response()->json(['expense' => $expense->load('project', 'budget')]);
    }

    private function authorizeBudget(Request $request, Budget $budget, string $ability): void
    {
        $this->authorizeMenu($request, 'finance', $ability);
        abort_if(! $request->user()->isGlobalAdmin() && $budget->location_id !== $request->user()->location_id, 403, 'Localisation non autorisee.');
    }

    private function authorizeExpenseApproval(Request $request, Expense $expense): void
    {
        $this->authorizeMenu($request, 'finance', 'approve');
        abort_if(! $request->user()->isGlobalAdmin() && $expense->location_id !== $request->user()->location_id, 403, 'Localisation non autorisee.');
    }
}
