<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $this->table('audit_logs', fn (Blueprint $table) => [
            $table->index(['location_id', 'created_at'], 'audit_location_created_idx'),
            $table->index(['user_id', 'created_at'], 'audit_user_created_idx'),
        ]);

        $this->table('beneficiaries', fn (Blueprint $table) => [
            $table->index(['location_id', 'project_id', 'workflow_status'], 'ben_loc_project_workflow_idx'),
            $table->index(['location_id', 'consent_status', 'created_at'], 'ben_loc_consent_created_idx'),
            $table->index(['last_name', 'first_name'], 'ben_name_lookup_idx'),
        ]);

        $this->table('beneficiary_documents', fn (Blueprint $table) => [
            $table->index(['beneficiary_id', 'validation_status'], 'ben_docs_status_idx'),
        ]);

        $this->table('activities', fn (Blueprint $table) => [
            $table->index(['project_id', 'status', 'planned_end_date'], 'activities_project_status_due_idx'),
            $table->index(['location_id', 'status'], 'activities_location_status_idx'),
        ]);

        $this->table('indicator_achievements', fn (Blueprint $table) => [
            $table->index(['indicator_id', 'period'], 'indicator_ach_period_idx'),
            $table->index(['location_id', 'reported_at'], 'indicator_ach_location_date_idx'),
        ]);

        $this->table('expenses', fn (Blueprint $table) => [
            $table->index(['location_id', 'workflow_status', 'expense_date'], 'expenses_loc_workflow_date_idx'),
            $table->index(['budget_id', 'workflow_status'], 'expenses_budget_workflow_idx'),
        ]);

        $this->table('cash_journal_entries', fn (Blueprint $table) => [
            $table->index(['project_id', 'entry_date', 'status'], 'cash_project_date_status_idx'),
            $table->index(['cashbox', 'entry_date'], 'cashbox_date_idx'),
        ]);

        $this->table('employees', fn (Blueprint $table) => [
            $table->index(['location_id', 'department', 'status'], 'employees_loc_dept_status_idx'),
            $table->index(['email'], 'employees_email_idx'),
        ]);

        $this->table('contracts', fn (Blueprint $table) => [
            $table->index(['employee_id', 'status', 'end_date'], 'contracts_employee_status_end_idx'),
        ]);

        $this->table('leaves', fn (Blueprint $table) => [
            $table->index(['employee_id', 'workflow_status', 'starts_at'], 'leaves_employee_workflow_start_idx'),
        ]);

        $this->table('stock_items', fn (Blueprint $table) => [
            $table->index(['warehouse_id', 'category'], 'stock_items_warehouse_category_idx'),
        ]);

        $this->table('warehouses', fn (Blueprint $table) => [
            $table->index(['location_id', 'status'], 'warehouses_location_status_idx'),
        ]);

        $this->table('managed_documents', fn (Blueprint $table) => [
            $table->index(['location_id', 'confidentiality', 'validation_status'], 'docs_loc_conf_validation_idx'),
            $table->index(['expires_at', 'validation_status'], 'docs_expiry_validation_idx'),
        ]);

        $this->table('community_feedback', fn (Blueprint $table) => [
            $table->index(['location_id', 'priority', 'status'], 'feedback_loc_priority_status_idx'),
            $table->index(['received_at', 'status'], 'feedback_received_status_idx'),
        ]);

        $this->table('purchase_requests', fn (Blueprint $table) => [
            $table->index(['project_id', 'workflow_status', 'needed_by'], 'purchase_project_workflow_due_idx'),
        ]);

        $this->table('purchase_orders', fn (Blueprint $table) => [
            $table->index(['purchase_request_id', 'delivery_status'], 'orders_request_delivery_idx'),
            $table->index(['supplier_id', 'workflow_status'], 'orders_supplier_workflow_idx'),
        ]);

        $this->table('communication_messages', fn (Blueprint $table) => [
            $table->index(['sender_id', 'sent_at'], 'comm_sender_sent_idx'),
        ]);

    }

    public function down(): void
    {
        $indexes = [
            'audit_logs' => ['audit_location_created_idx', 'audit_user_created_idx'],
            'beneficiaries' => ['ben_loc_project_workflow_idx', 'ben_loc_consent_created_idx', 'ben_name_lookup_idx'],
            'beneficiary_documents' => ['ben_docs_status_idx'],
            'activities' => ['activities_project_status_due_idx', 'activities_location_status_idx'],
            'indicator_achievements' => ['indicator_ach_period_idx', 'indicator_ach_location_date_idx'],
            'expenses' => ['expenses_loc_workflow_date_idx', 'expenses_budget_workflow_idx'],
            'cash_journal_entries' => ['cash_project_date_status_idx', 'cashbox_date_idx'],
            'employees' => ['employees_loc_dept_status_idx', 'employees_email_idx'],
            'contracts' => ['contracts_employee_status_end_idx'],
            'leaves' => ['leaves_employee_workflow_start_idx'],
            'stock_items' => ['stock_items_warehouse_category_idx'],
            'warehouses' => ['warehouses_location_status_idx'],
            'managed_documents' => ['docs_loc_conf_validation_idx', 'docs_expiry_validation_idx'],
            'community_feedback' => ['feedback_loc_priority_status_idx', 'feedback_received_status_idx'],
            'purchase_requests' => ['purchase_project_workflow_due_idx'],
            'purchase_orders' => ['orders_request_delivery_idx', 'orders_supplier_workflow_idx'],
            'communication_messages' => ['comm_sender_sent_idx'],
        ];

        foreach ($indexes as $tableName => $tableIndexes) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            Schema::table($tableName, function (Blueprint $table) use ($tableIndexes) {
                foreach ($tableIndexes as $index) {
                    $table->dropIndex($index);
                }
            });
        }
    }

    private function table(string $tableName, callable $callback): void
    {
        if (! Schema::hasTable($tableName)) {
            return;
        }

        Schema::table($tableName, $callback);
    }
};
