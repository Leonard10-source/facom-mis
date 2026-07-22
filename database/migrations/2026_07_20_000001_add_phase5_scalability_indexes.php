<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $this->index('users', ['role', 'location_id', 'is_active'], 'users_role_location_active_idx');
        $this->index('permissions', ['user_id', 'menu_id', 'can_read', 'can_export'], 'permissions_user_menu_read_export_idx');
        $this->index('permissions', ['role', 'menu_id', 'can_read', 'can_export'], 'permissions_role_menu_read_export_idx');
        $this->index('sessions', ['user_id', 'last_activity'], 'sessions_user_activity_idx');

        $this->index('projects', ['status', 'workflow_status', 'created_at'], 'projects_status_workflow_created_idx');
        $this->index('projects', ['location_id', 'created_at'], 'projects_location_created_idx');
        $this->index('households', ['location_id', 'workflow_status'], 'households_location_workflow_idx');
        $this->index('intervention_histories', ['beneficiary_id', 'intervention_date'], 'interventions_beneficiary_date_idx');
        $this->index('intervention_histories', ['project_id', 'intervention_date'], 'interventions_project_date_idx');
        $this->index('indicators', ['project_id', 'target_value'], 'indicators_project_target_idx');

        $this->index('budgets', ['location_id', 'workflow_status', 'status'], 'budgets_location_workflow_status_idx');
        $this->index('budgets', ['project_id', 'workflow_status'], 'budgets_project_workflow_idx');
        $this->index('expenses', ['project_id', 'workflow_status', 'expense_date'], 'expenses_project_workflow_date_idx');
        $this->index('expenses', ['location_id', 'status', 'expense_date'], 'expenses_location_status_date_idx');

        $this->index('bi_exports', ['location_id', 'status', 'generated_at'], 'bi_exports_location_status_generated_idx');
        $this->index('bi_snapshots', ['location_id', 'generated_at'], 'bi_snapshots_location_generated_idx');
        $this->index('notification_deliveries', ['critical_alert_id', 'status'], 'notif_deliveries_alert_status_idx');
        $this->index('notification_recipients', ['notification_rule_id', 'is_active'], 'notif_recipients_rule_active_idx');
        $this->index('approval_requests', ['requested_by', 'status', 'submitted_at'], 'approval_requested_status_submitted_idx');
        $this->index('feedback_resolutions', ['community_feedback_id', 'resolved_at'], 'feedback_resolutions_case_resolved_idx');

        $this->addSessionUserForeignKey();
    }

    public function down(): void
    {
        $this->dropSessionUserForeignKey();

        $indexes = [
            'users' => ['users_role_location_active_idx'],
            'permissions' => ['permissions_user_menu_read_export_idx', 'permissions_role_menu_read_export_idx'],
            'sessions' => ['sessions_user_activity_idx'],
            'projects' => ['projects_status_workflow_created_idx', 'projects_location_created_idx'],
            'households' => ['households_location_workflow_idx'],
            'intervention_histories' => ['interventions_beneficiary_date_idx', 'interventions_project_date_idx'],
            'indicators' => ['indicators_project_target_idx'],
            'budgets' => ['budgets_location_workflow_status_idx', 'budgets_project_workflow_idx'],
            'expenses' => ['expenses_project_workflow_date_idx', 'expenses_location_status_date_idx'],
            'bi_exports' => ['bi_exports_location_status_generated_idx'],
            'bi_snapshots' => ['bi_snapshots_location_generated_idx'],
            'notification_deliveries' => ['notif_deliveries_alert_status_idx'],
            'notification_recipients' => ['notif_recipients_rule_active_idx'],
            'approval_requests' => ['approval_requested_status_submitted_idx'],
            'feedback_resolutions' => ['feedback_resolutions_case_resolved_idx'],
        ];

        foreach ($indexes as $tableName => $tableIndexes) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            Schema::table($tableName, function (Blueprint $table) use ($tableIndexes) {
                foreach ($tableIndexes as $indexName) {
                    $table->dropIndex($indexName);
                }
            });
        }
    }

    private function index(string $tableName, array $columns, string $indexName): void
    {
        if (! Schema::hasTable($tableName)) {
            return;
        }

        foreach ($columns as $column) {
            if (! Schema::hasColumn($tableName, $column)) {
                return;
            }
        }

        Schema::table($tableName, fn (Blueprint $table) => $table->index($columns, $indexName));
    }

    private function addSessionUserForeignKey(): void
    {
        if (! Schema::hasTable('sessions') || Schema::getConnection()->getDriverName() === 'sqlite') {
            return;
        }

        Schema::table('sessions', function (Blueprint $table) {
            $table->foreign('user_id', 'sessions_user_id_fk')->references('id')->on('users')->nullOnDelete();
        });
    }

    private function dropSessionUserForeignKey(): void
    {
        if (! Schema::hasTable('sessions') || Schema::getConnection()->getDriverName() === 'sqlite') {
            return;
        }

        Schema::table('sessions', fn (Blueprint $table) => $table->dropForeign('sessions_user_id_fk'));
    }
};
