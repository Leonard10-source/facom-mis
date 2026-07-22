<?php

use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\BeneficiaryController;
use App\Http\Controllers\Api\V1\ProjectController;
use App\Http\Controllers\Api\V1\MealController;
use App\Http\Controllers\Api\V1\FinanceController;
use App\Http\Controllers\Api\V1\HrController;
use App\Http\Controllers\Api\V1\DocumentsController;
use App\Http\Controllers\Api\V1\TrainingController;
use App\Http\Controllers\Api\V1\AssetsController;
use App\Http\Controllers\Api\V1\RisksController;
use App\Http\Controllers\Api\V1\LogisticsController;
use App\Http\Controllers\Api\V1\PartnershipsController;
use App\Http\Controllers\Api\V1\CommunicationController;
use App\Http\Controllers\Api\V1\SecurityController;
use App\Http\Controllers\Api\V1\OperationsSupportController;
use App\Http\Controllers\Api\V1\ProcurementController;
use App\Http\Controllers\Api\V1\ExecutiveController;
use App\Http\Controllers\Api\V1\PortalController;
use App\Http\Controllers\Api\V1\MobileController;
use App\Http\Controllers\Api\V1\EngagementController;
use App\Http\Controllers\Api\V1\RegistryCrudController;
use App\Http\Controllers\FacomApiController;
use App\Http\Controllers\HealthController;
use App\Http\Controllers\MvpApiController;
use App\Http\Controllers\SpaController;
use Illuminate\Support\Facades\Route;

Route::view('/', 'app');
Route::get('/healthz', HealthController::class);

Route::prefix('api')->controller(FacomApiController::class)->group(function () {
    Route::post('/login', 'login')->middleware(['guest', 'throttle:12,1']);
    Route::post('/login/mfa', 'verifyMfa')->middleware(['guest', 'throttle:12,1']);
    Route::get('/me', 'me');

    Route::middleware('auth')->group(function () {
        Route::post('/logout', 'logout');
        Route::put('/profile', 'updateProfile');
        Route::post('/mfa/setup', 'beginMfaSetup');
        Route::post('/mfa/confirm', 'confirmMfaSetup');
        Route::post('/mfa/disable', 'disableMfa');

        Route::get('/locations', 'locations');
        Route::post('/locations', 'storeLocation');
        Route::put('/locations/{location}', 'updateLocation');
        Route::delete('/locations/{location}', 'destroyLocation');

        Route::get('/users', 'users');
        Route::post('/users', 'storeUser');
        Route::put('/users/{user}', 'updateUser');
        Route::post('/users/{user}/lock', 'toggleUserLock');
        Route::delete('/users/{user}', 'destroyUser');

        Route::get('/menus', 'menus');
        Route::get('/permissions', 'menus');
        Route::post('/permissions', 'syncPermissions');
        Route::post('/permissions/sync', 'syncPermissions');
        Route::get('/audit-logs', 'auditLogs');

        Route::get('/modules/{menuKey}/records', 'records');
        Route::post('/modules/{menuKey}/records', 'storeRecord');
        Route::put('/modules/{menuKey}/records/{record}', 'updateRecord');
        Route::delete('/modules/{menuKey}/records/{record}', 'destroyRecord');
    });
});

Route::prefix('api/public')->controller(PortalController::class)->group(function () {
    Route::get('/portal', 'publicPortal');
    Route::post('/contact', 'storePublicContact')->middleware('throttle:10,1');
});

Route::prefix('api/v1')->middleware(['auth', 'throttle:120,1'])->group(function () {
    Route::get('/exports/{moduleKey}/{format}', [MvpApiController::class, 'exportModule']);

    Route::get('/dashboard', [DashboardController::class, 'index']);
    Route::get('/reports/program-summary', [DashboardController::class, 'programSummary']);
    Route::get('/reports/program-summary/export.csv', [DashboardController::class, 'exportProgramSummaryCsv']);

    Route::get('/beneficiaries/summary', [BeneficiaryController::class, 'summary']);
    Route::get('/beneficiaries/documents', [BeneficiaryController::class, 'indexDocuments']);
    Route::get('/beneficiaries/households', [BeneficiaryController::class, 'indexHouseholds']);
    Route::post('/beneficiaries/households', [BeneficiaryController::class, 'storeHousehold']);
    Route::get('/beneficiaries', [BeneficiaryController::class, 'index']);
    Route::post('/beneficiaries', [BeneficiaryController::class, 'store']);
    Route::get('/beneficiaries/{beneficiary}', [BeneficiaryController::class, 'show']);
    Route::put('/beneficiaries/{beneficiary}', [BeneficiaryController::class, 'update']);
    Route::delete('/beneficiaries/{beneficiary}', [BeneficiaryController::class, 'destroy']);
    Route::get('/beneficiaries/{beneficiary}/documents', [BeneficiaryController::class, 'documents']);
    Route::post('/beneficiaries/{beneficiary}/documents', [BeneficiaryController::class, 'storeDocument']);
    Route::get('/beneficiary-documents/{document}/download', [BeneficiaryController::class, 'downloadDocument']);
    Route::post('/beneficiary-documents/{document}/validate', [BeneficiaryController::class, 'validateDocument']);
    Route::delete('/beneficiary-documents/{document}', [BeneficiaryController::class, 'destroyDocument']);

    Route::get('/projects/summary', [ProjectController::class, 'summary']);
    Route::get('/projects/activities', [ProjectController::class, 'indexActivities']);
    Route::get('/projects/stakeholders', [ProjectController::class, 'stakeholders']);
    Route::get('/projects', [ProjectController::class, 'index']);
    Route::post('/projects', [ProjectController::class, 'store']);
    Route::get('/projects/{project}', [ProjectController::class, 'show']);
    Route::put('/projects/{project}', [ProjectController::class, 'update']);
    Route::delete('/projects/{project}', [ProjectController::class, 'destroy']);
    Route::get('/projects/{project}/activities', [ProjectController::class, 'activities']);
    Route::post('/projects/{project}/activities', [ProjectController::class, 'storeActivity']);
    Route::put('/projects/{project}/activities/{activity}', [ProjectController::class, 'updateActivity']);

    Route::get('/meal/summary', [MealController::class, 'summary']);
    Route::get('/meal/achievements', [MealController::class, 'indexAchievements']);
    Route::put('/meal/achievements/{achievement}', [MealController::class, 'updateAchievement']);
    Route::delete('/meal/achievements/{achievement}', [MealController::class, 'destroyAchievement']);
    Route::get('/meal/targets', [MealController::class, 'indexTargets']);
    Route::post('/meal/targets', [MealController::class, 'storeTarget']);
    Route::put('/meal/targets/{target}', [MealController::class, 'updateTarget']);
    Route::delete('/meal/targets/{target}', [MealController::class, 'destroyTarget']);
    Route::get('/meal/indicators', [MealController::class, 'indicators']);
    Route::post('/meal/indicators', [MealController::class, 'storeIndicator']);
    Route::get('/meal/indicators/{indicator}', [MealController::class, 'showIndicator']);
    Route::put('/meal/indicators/{indicator}', [MealController::class, 'updateIndicator']);
    Route::delete('/meal/indicators/{indicator}', [MealController::class, 'destroyIndicator']);
    Route::post('/meal/indicators/{indicator}/achievements', [MealController::class, 'storeAchievement']);

    Route::get('/finance/summary', [FinanceController::class, 'summary']);
    Route::get('/finance/budgets', [FinanceController::class, 'indexBudgets']);
    Route::post('/finance/budgets', [FinanceController::class, 'storeBudget']);
    Route::get('/finance/budgets/{budget}', [FinanceController::class, 'showBudget']);
    Route::post('/finance/budgets/{budget}/lines', [FinanceController::class, 'storeBudgetLine']);
    Route::get('/finance/expenses', [FinanceController::class, 'indexExpenses']);
    Route::post('/finance/expenses', [FinanceController::class, 'storeExpense']);
    Route::post('/finance/expenses/{expense}/approve', [FinanceController::class, 'approveExpense']);
    Route::post('/finance/expenses/{expense}/reject', [FinanceController::class, 'rejectExpense']);
    Route::get('/finance/cash-journal', [FinanceController::class, 'indexCashJournal']);
    Route::post('/finance/cash-journal', [FinanceController::class, 'storeCashJournalEntry']);

    Route::get('/hr/summary', [HrController::class, 'summary']);
    Route::get('/hr/employees', [HrController::class, 'indexEmployees']);
    Route::post('/hr/employees', [HrController::class, 'storeEmployee']);
    Route::get('/hr/employees/{employee}', [HrController::class, 'showEmployee']);
    Route::put('/hr/employees/{employee}', [HrController::class, 'updateEmployee']);
    Route::delete('/hr/employees/{employee}', [HrController::class, 'destroyEmployee']);
    Route::get('/hr/contracts', [HrController::class, 'indexContracts']);
    Route::post('/hr/contracts', [HrController::class, 'storeContract']);
    Route::put('/hr/contracts/{contract}', [HrController::class, 'updateContract']);
    Route::get('/hr/leaves', [HrController::class, 'indexLeaves']);
    Route::post('/hr/leaves', [HrController::class, 'storeLeave']);
    Route::put('/hr/leaves/{leave}', [HrController::class, 'updateLeave']);
    Route::get('/hr/timesheets', [HrController::class, 'indexTimesheets']);
    Route::post('/hr/timesheets', [HrController::class, 'storeTimesheet']);
    Route::put('/hr/timesheets/{timesheet}', [HrController::class, 'updateTimesheet']);
    Route::get('/hr/payroll', [HrController::class, 'indexPayroll']);
    Route::post('/hr/payroll', [HrController::class, 'storePayrollEntry']);
    Route::get('/hr/performance-reviews', [HrController::class, 'indexPerformanceReviews']);
    Route::post('/hr/performance-reviews', [HrController::class, 'storePerformanceReview']);
    Route::put('/hr/performance-reviews/{review}', [HrController::class, 'updatePerformanceReview']);

    Route::get('/documents/summary', [DocumentsController::class, 'summary']);
    Route::get('/documents/folders', [DocumentsController::class, 'indexFolders']);
    Route::post('/documents/folders', [DocumentsController::class, 'storeFolder']);
    Route::get('/documents', [DocumentsController::class, 'indexDocuments']);
    Route::post('/documents', [DocumentsController::class, 'storeDocument']);
    Route::post('/documents/{document}/validate', [DocumentsController::class, 'validateDocument']);
    Route::get('/documents/{document}/download', [DocumentsController::class, 'downloadDocument']);

    Route::get('/training/summary', [TrainingController::class, 'summary']);
    Route::post('/training/sessions', [TrainingController::class, 'storeSession']);
    Route::put('/training/sessions/{session}', [TrainingController::class, 'updateSession']);
    Route::delete('/training/sessions/{session}', [TrainingController::class, 'destroySession']);
    Route::post('/training/sessions/{session}/participants', [TrainingController::class, 'storeParticipant']);
    Route::put('/training/participants/{participant}', [TrainingController::class, 'updateParticipant']);
    Route::delete('/training/participants/{participant}', [TrainingController::class, 'destroyParticipant']);
    Route::post('/training/participants/{participant}/attendances', [TrainingController::class, 'storeAttendance']);
    Route::post('/training/participants/{participant}/certificates', [TrainingController::class, 'issueCertificate']);

    Route::get('/assets/summary', [AssetsController::class, 'summary']);
    Route::post('/assets', [AssetsController::class, 'store']);
    Route::put('/assets/{asset}', [AssetsController::class, 'update']);
    Route::delete('/assets/{asset}', [AssetsController::class, 'destroy']);
    Route::post('/assets/{asset}/assignments', [AssetsController::class, 'storeAssignment']);
    Route::put('/assets/assignments/{assignment}', [AssetsController::class, 'updateAssignment']);
    Route::post('/assets/{asset}/maintenances', [AssetsController::class, 'storeMaintenance']);
    Route::put('/assets/maintenances/{maintenance}', [AssetsController::class, 'updateMaintenance']);

    Route::get('/risks/summary', [RisksController::class, 'summary']);
    Route::post('/risks', [RisksController::class, 'storeRisk']);
    Route::post('/risks/{risk}/mitigations', [RisksController::class, 'storeMitigation']);
    Route::post('/risks/controls', [RisksController::class, 'storeControl']);

    Route::get('/logistics/summary', [LogisticsController::class, 'summary']);
    Route::get('/logistics/warehouses', [LogisticsController::class, 'indexWarehouses']);
    Route::post('/logistics/warehouses', [LogisticsController::class, 'storeWarehouse']);
    Route::get('/logistics/warehouses/{warehouse}', [LogisticsController::class, 'showWarehouse']);
    Route::put('/logistics/warehouses/{warehouse}', [LogisticsController::class, 'updateWarehouse']);
    Route::delete('/logistics/warehouses/{warehouse}', [LogisticsController::class, 'destroyWarehouse']);
    Route::get('/logistics/items', [LogisticsController::class, 'indexItems']);
    Route::post('/logistics/items', [LogisticsController::class, 'storeItem']);
    Route::get('/logistics/items/{item}', [LogisticsController::class, 'showItem']);
    Route::put('/logistics/items/{item}', [LogisticsController::class, 'updateItem']);
    Route::delete('/logistics/items/{item}', [LogisticsController::class, 'destroyItem']);
    Route::get('/logistics/movements', [LogisticsController::class, 'indexMovements']);
    Route::post('/logistics/items/{item}/movements', [LogisticsController::class, 'storeMovement']);

    Route::get('/partnerships/summary', [PartnershipsController::class, 'summary']);
    Route::get('/partnerships/partners', [PartnershipsController::class, 'indexPartners']);
    Route::post('/partnerships/partners', [PartnershipsController::class, 'storePartner']);
    Route::get('/partnerships/partners/{partner}', [PartnershipsController::class, 'showPartner']);
    Route::put('/partnerships/partners/{partner}', [PartnershipsController::class, 'updatePartner']);
    Route::delete('/partnerships/partners/{partner}', [PartnershipsController::class, 'destroyPartner']);
    Route::get('/partnerships/contacts', [PartnershipsController::class, 'indexContacts']);
    Route::post('/partnerships/partners/{partner}/contacts', [PartnershipsController::class, 'storeContact']);
    Route::put('/partnerships/contacts/{contact}', [PartnershipsController::class, 'updateContact']);
    Route::delete('/partnerships/contacts/{contact}', [PartnershipsController::class, 'destroyContact']);
    Route::get('/partnerships/agreements', [PartnershipsController::class, 'indexAgreements']);
    Route::post('/partnerships/agreements', [PartnershipsController::class, 'storeAgreement']);
    Route::get('/partnerships/agreements/{agreement}', [PartnershipsController::class, 'showAgreement']);
    Route::put('/partnerships/agreements/{agreement}', [PartnershipsController::class, 'updateAgreement']);
    Route::delete('/partnerships/agreements/{agreement}', [PartnershipsController::class, 'destroyAgreement']);
    Route::get('/partnerships/donors', [PartnershipsController::class, 'indexDonors']);
    Route::post('/partnerships/donors', [PartnershipsController::class, 'storeDonor']);
    Route::put('/partnerships/donors/{donor}', [PartnershipsController::class, 'updateDonor']);
    Route::delete('/partnerships/donors/{donor}', [PartnershipsController::class, 'destroyDonor']);

    Route::get('/gis/summary', [OperationsSupportController::class, 'gisSummary']);
    Route::post('/gis/layers', [OperationsSupportController::class, 'storeGisLayer']);
    Route::post('/gis/features', [OperationsSupportController::class, 'storeGisFeature']);

    Route::get('/audit/summary', [SecurityController::class, 'summary']);
    Route::get('/audit/accounts', [SecurityController::class, 'indexAccounts']);
    Route::post('/audit/accounts/{user}/lock', [SecurityController::class, 'lockAccount']);
    Route::post('/audit/accounts/{user}/unlock', [SecurityController::class, 'unlockAccount']);
    Route::get('/audit/login-logs', [SecurityController::class, 'indexLoginLogs']);
    Route::get('/audit/action-logs', [SecurityController::class, 'indexActionLogs']);
    Route::get('/audit/incidents', [SecurityController::class, 'indexIncidents']);
    Route::post('/audit/incidents', [SecurityController::class, 'storeIncident']);
    Route::get('/audit/exports/{type}', [SecurityController::class, 'exportCsv']);
    Route::get('/audit/access-reviews', [SecurityController::class, 'indexAccessReviews']);
    Route::post('/audit/access-reviews', [SecurityController::class, 'storeAccessReview']);
    Route::put('/audit/access-reviews/{review}', [SecurityController::class, 'updateAccessReview']);
    Route::get('/audit/sessions', [SecurityController::class, 'indexSessions']);
    Route::delete('/audit/sessions/{sessionId}', [SecurityController::class, 'revokeSession']);
    Route::post('/audit/sessions/users/{user}/revoke', [SecurityController::class, 'revokeUserSessions']);
    Route::get('/audit/alerts', [SecurityController::class, 'indexAlerts']);
    Route::post('/audit/alerts/{alert}/acknowledge', [SecurityController::class, 'acknowledgeAlert']);

    Route::get('/procurement/summary', [ProcurementController::class, 'summary']);
    Route::post('/procurement/suppliers', [ProcurementController::class, 'storeSupplier']);
    Route::post('/procurement/requests', [ProcurementController::class, 'storePurchaseRequest']);
    Route::post('/procurement/requests/{purchaseRequest}/lines', [ProcurementController::class, 'storePurchaseRequestLine']);
    Route::post('/procurement/orders', [ProcurementController::class, 'storePurchaseOrder']);

    Route::get('/executive/summary', [ExecutiveController::class, 'summary']);
    Route::post('/executive/snapshots', [ExecutiveController::class, 'storeSnapshot']);
    Route::get('/executive/export.csv', [ExecutiveController::class, 'exportCsv']);

    Route::get('/portal/summary', [PortalController::class, 'summary']);
    Route::post('/portal/pages', [PortalController::class, 'storePage']);
    Route::post('/portal/posts', [PortalController::class, 'storePost']);

    Route::get('/mobile/summary', [MobileController::class, 'summary']);
    Route::post('/mobile/devices', [MobileController::class, 'registerDevice']);
    Route::post('/mobile/packages', [MobileController::class, 'storeOfflinePackage']);
    Route::post('/mobile/pull', [MobileController::class, 'pull']);
    Route::post('/mobile/push', [MobileController::class, 'push']);

    Route::get('/notifications/summary', [EngagementController::class, 'notificationsSummary']);
    Route::post('/notifications/rules', [EngagementController::class, 'storeNotificationRule']);
    Route::post('/notifications/rules/{rule}/recipients', [EngagementController::class, 'storeNotificationRecipient']);
    Route::post('/notifications/alerts', [EngagementController::class, 'storeCriticalAlert']);
    Route::post('/notifications/alerts/{alert}/acknowledge', [EngagementController::class, 'acknowledgeCriticalAlert']);

    Route::get('/workflow/summary', [EngagementController::class, 'workflowSummary']);
    Route::post('/workflow/definitions', [EngagementController::class, 'storeWorkflowDefinition']);
    Route::post('/workflow/definitions/{definition}/steps', [EngagementController::class, 'storeWorkflowStep']);
    Route::post('/workflow/requests', [EngagementController::class, 'storeApprovalRequest']);
    Route::post('/workflow/requests/{approvalRequest}/decide', [EngagementController::class, 'decideApprovalRequest']);

    Route::get('/communication/summary', [CommunicationController::class, 'summary']);
    Route::get('/communication/messages', [CommunicationController::class, 'indexMessages']);
    Route::post('/communication/messages', [CommunicationController::class, 'storeMessage']);
    Route::get('/communication/messages/{message}', [CommunicationController::class, 'showMessage']);
    Route::delete('/communication/messages/{message}', [CommunicationController::class, 'destroyMessage']);
    Route::get('/communication/groups', [CommunicationController::class, 'indexGroups']);
    Route::post('/communication/groups', [CommunicationController::class, 'storeGroup']);
    Route::put('/communication/groups/{group}', [CommunicationController::class, 'updateGroup']);
    Route::delete('/communication/groups/{group}', [CommunicationController::class, 'destroyGroup']);
    Route::get('/communication/announcements', [CommunicationController::class, 'indexAnnouncements']);
    Route::post('/communication/announcements', [CommunicationController::class, 'storeAnnouncement']);
    Route::get('/communication/announcements/{announcement}', [CommunicationController::class, 'showAnnouncement']);
    Route::put('/communication/announcements/{announcement}', [CommunicationController::class, 'updateAnnouncement']);
    Route::delete('/communication/announcements/{announcement}', [CommunicationController::class, 'destroyAnnouncement']);
    Route::get('/communication/recipients', [CommunicationController::class, 'indexRecipients']);
    Route::post('/communication/recipients/{recipient}/acknowledge', [CommunicationController::class, 'acknowledgeMessage']);
    Route::post('/communication/announcements/{announcement}/acknowledge', [CommunicationController::class, 'acknowledgeAnnouncement']);

    Route::get('/feedback/summary', [EngagementController::class, 'feedbackSummary']);
    Route::post('/feedback/channels', [EngagementController::class, 'storeFeedbackChannel']);
    Route::post('/feedback/cases', [EngagementController::class, 'storeCommunityFeedback']);
    Route::post('/feedback/cases/{feedback}/assign', [EngagementController::class, 'assignCommunityFeedback']);
    Route::post('/feedback/cases/{feedback}/resolve', [EngagementController::class, 'resolveCommunityFeedback']);

    Route::get('/registry/{module}/{id}', [RegistryCrudController::class, 'show'])->whereNumber('id');
    Route::put('/registry/{module}/{id}', [RegistryCrudController::class, 'update'])->whereNumber('id');
    Route::delete('/registry/{module}/{id}', [RegistryCrudController::class, 'destroy'])->whereNumber('id');
});

Route::fallback(SpaController::class);
