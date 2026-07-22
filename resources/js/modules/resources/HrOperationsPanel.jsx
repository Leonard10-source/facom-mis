import { useState } from 'react';
import { Button } from '../../components/ui/Button';

const STATUS_LABELS = {
    active: 'Actif',
    draft: 'Brouillon',
    expired: 'Expire',
    terminated: 'Termine',
    submitted: 'Soumis',
    validated: 'Valide',
    approved: 'Approuve',
    rejected: 'Rejete',
    archived: 'Archive',
    paid: 'Paye',
    void: 'Annule',
};

function labelOf(value) {
    return STATUS_LABELS[value] || value || '—';
}

function formatDate(value) {
    if (!value) return '—';
    return String(value).slice(0, 10);
}

function employeeName(item) {
    const employee = item.employee || {};
    const name = `${employee.first_name || ''} ${employee.last_name || ''}`.trim();
    return name || employee.employee_code || `Employe #${item.employee_id || '—'}`;
}

function PanelShell({
    title,
    subtitle,
    statusFilter,
    statusOptions,
    onStatusChange,
    canCreate,
    createOpen,
    onToggleCreate,
    createLabel,
    children,
    form = null,
}) {
    return (
        <section className="admin-directory-card hr-ops-panel">
            <div className="admin-directory-head">
                <div>
                    <strong>{title}</strong>
                    <small>{subtitle}</small>
                </div>
                <div className="table-header-actions">
                    {statusOptions?.length > 0 && (
                        <select
                            className="hr-ops-filter"
                            value={statusFilter}
                            onChange={(e) => onStatusChange(e.target.value)}
                            aria-label="Filtrer par statut"
                        >
                            <option value="">Tous les statuts</option>
                            {statusOptions.map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </select>
                    )}
                    {canCreate && (
                        <Button type="button" size="sm" variant={createOpen ? 'ghost' : 'primary'} onClick={onToggleCreate}>
                            {createOpen ? 'Fermer' : createLabel}
                        </Button>
                    )}
                </div>
            </div>

            {createOpen && form}

            <div className="hr-ops-body">
                {children}
            </div>
        </section>
    );
}

function EmptyState({ text }) {
    return <p className="muted" style={{ padding: '8px 16px 16px' }}>{text}</p>;
}

export function HrContractsPanel({
    items = [],
    employees = [],
    canCreate,
    canUpdate,
    busy,
    statusFilter,
    onStatusChange,
    onCreate,
    onUpdateStatus,
    onOpenEmployee,
}) {
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({
        employee_id: '',
        contract_type: 'CDD',
        start_date: '',
        end_date: '',
        salary_amount: '',
        currency: 'USD',
        status: 'active',
    });

    async function submit(event) {
        event.preventDefault();
        await onCreate({
            ...form,
            salary_amount: form.salary_amount === '' ? null : Number(form.salary_amount),
            end_date: form.end_date || null,
        });
        setForm({
            employee_id: '',
            contract_type: 'CDD',
            start_date: '',
            end_date: '',
            salary_amount: '',
            currency: 'USD',
            status: 'active',
        });
        setOpen(false);
    }

    return (
        <PanelShell
            title="Contrats"
            subtitle={`${items.length} contrat(s) · renouvellement et suivi des echeances`}
            statusFilter={statusFilter}
            statusOptions={[['active', 'Actifs'], ['draft', 'Brouillon'], ['expired', 'Expires'], ['terminated', 'Resilies']]}
            onStatusChange={onStatusChange}
            canCreate={canCreate}
            createOpen={open}
            onToggleCreate={() => setOpen((v) => !v)}
            createLabel="Nouveau contrat"
            form={(
                <form className="hr-inline-form" style={{ margin: 16 }} onSubmit={submit}>
                    <label>Employe
                        <select value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} required>
                            <option value="">Selectionner</option>
                            {employees.map((employee) => (
                                <option key={employee.id} value={employee.id}>
                                    {`${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.employee_code}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>Type
                        <input value={form.contract_type} onChange={(e) => setForm({ ...form, contract_type: e.target.value })} required />
                    </label>
                    <label>Debut
                        <input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required />
                    </label>
                    <label>Fin
                        <input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
                    </label>
                    <label>Salaire
                        <input type="number" min="0" step="0.01" value={form.salary_amount} onChange={(e) => setForm({ ...form, salary_amount: e.target.value })} />
                    </label>
                    <label>Devise
                        <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                            <option value="USD">USD</option>
                            <option value="CDF">CDF</option>
                        </select>
                    </label>
                    <div className="hr-inline-form-actions">
                        <Button loading={busy}>Enregistrer</Button>
                    </div>
                </form>
            )}
        >
            {items.length === 0 ? <EmptyState text="Aucun contrat pour ce filtre." /> : (
                <div className="admin-directory-list">
                    {items.map((item) => (
                        <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                            <div className="admin-person-identity">
                                <b className="tone-agent">CT</b>
                                <div>
                                    <strong>{item.contract_type || 'Contrat'}</strong>
                                    <small>{employeeName(item)}</small>
                                </div>
                            </div>
                            <div className="admin-person-meta">
                                <span>{formatDate(item.start_date)} → {formatDate(item.end_date)}</span>
                                <small>Periode</small>
                            </div>
                            <div className="admin-person-meta">
                                <span>{item.salary_amount ?? '—'} {item.currency || ''}</span>
                                <small>Salaire</small>
                            </div>
                            <div className="admin-person-status">
                                <i className={`status-pill ${item.status === 'active' ? 'success' : item.status === 'terminated' ? 'danger' : 'warning'}`}>
                                    {labelOf(item.status)}
                                </i>
                            </div>
                            <div className="table-actions registry-row-actions">
                                <button type="button" className="ghost-button button-sm" onClick={() => onOpenEmployee(item.employee || { id: item.employee_id })}>Fiche</button>
                                {canUpdate && item.status !== 'active' && (
                                    <button type="button" className="primary-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'active')}>Activer</button>
                                )}
                                {canUpdate && item.status === 'active' && (
                                    <button type="button" className="danger-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'terminated')}>Resilier</button>
                                )}
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </PanelShell>
    );
}

export function HrLeavesPanel({
    items = [],
    employees = [],
    canCreate,
    canApprove,
    busy,
    statusFilter,
    onStatusChange,
    onCreate,
    onUpdateStatus,
    onOpenEmployee,
}) {
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({
        employee_id: '',
        leave_type: 'Annuel',
        starts_at: '',
        ends_at: '',
        reason: '',
        workflow_status: 'submitted',
    });

    async function submit(event) {
        event.preventDefault();
        await onCreate({
            ...form,
            reason: form.reason || null,
        });
        setForm({
            employee_id: '',
            leave_type: 'Annuel',
            starts_at: '',
            ends_at: '',
            reason: '',
            workflow_status: 'submitted',
        });
        setOpen(false);
    }

    return (
        <PanelShell
            title="Conges"
            subtitle={`${items.length} demande(s) · validation et suivi des absences`}
            statusFilter={statusFilter}
            statusOptions={[['submitted', 'Soumis'], ['approved', 'Approuves'], ['rejected', 'Rejetes'], ['draft', 'Brouillon']]}
            onStatusChange={onStatusChange}
            canCreate={canCreate}
            createOpen={open}
            onToggleCreate={() => setOpen((v) => !v)}
            createLabel="Nouvelle demande"
            form={(
                <form className="hr-inline-form" style={{ margin: 16 }} onSubmit={submit}>
                    <label>Employe
                        <select value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} required>
                            <option value="">Selectionner</option>
                            {employees.map((employee) => (
                                <option key={employee.id} value={employee.id}>
                                    {`${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.employee_code}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>Type
                        <select value={form.leave_type} onChange={(e) => setForm({ ...form, leave_type: e.target.value })}>
                            <option value="Annuel">Annuel</option>
                            <option value="Maladie">Maladie</option>
                            <option value="Sans solde">Sans solde</option>
                            <option value="Maternite">Maternite</option>
                            <option value="Autre">Autre</option>
                        </select>
                    </label>
                    <label>Debut
                        <input type="date" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} required />
                    </label>
                    <label>Fin
                        <input type="date" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} required />
                    </label>
                    <label className="span-2">Motif
                        <textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} rows={2} />
                    </label>
                    <div className="hr-inline-form-actions">
                        <Button loading={busy}>Soumettre</Button>
                    </div>
                </form>
            )}
        >
            {items.length === 0 ? <EmptyState text="Aucune demande de conge pour ce filtre." /> : (
                <div className="admin-directory-list">
                    {items.map((item) => (
                        <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                            <div className="admin-person-identity">
                                <b className="tone-manager">CG</b>
                                <div>
                                    <strong>{item.leave_type || 'Conge'}</strong>
                                    <small>{employeeName(item)}</small>
                                </div>
                            </div>
                            <div className="admin-person-meta">
                                <span>{formatDate(item.starts_at)} → {formatDate(item.ends_at)}</span>
                                <small>Periode</small>
                            </div>
                            <div className="admin-person-meta">
                                <span>{item.reason || '—'}</span>
                                <small>Motif</small>
                            </div>
                            <div className="admin-person-status">
                                <i className={`status-pill ${item.workflow_status === 'approved' ? 'success' : item.workflow_status === 'rejected' ? 'danger' : 'warning'}`}>
                                    {labelOf(item.workflow_status)}
                                </i>
                            </div>
                            <div className="table-actions registry-row-actions">
                                <button type="button" className="ghost-button button-sm" onClick={() => onOpenEmployee(item.employee || { id: item.employee_id })}>Fiche</button>
                                {canApprove && ['submitted', 'validated'].includes(item.workflow_status) && (
                                    <>
                                        <button type="button" className="primary-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'approved')}>Approuver</button>
                                        <button type="button" className="danger-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'rejected')}>Rejeter</button>
                                    </>
                                )}
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </PanelShell>
    );
}

export function HrTimesheetsPanel({
    items = [],
    employees = [],
    projects = [],
    canCreate,
    canApprove,
    busy,
    statusFilter,
    onStatusChange,
    onCreate,
    onUpdateStatus,
    onOpenEmployee,
}) {
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({
        employee_id: '',
        project_id: '',
        timesheet_date: '',
        hours: '8',
        activity_summary: '',
        status: 'submitted',
    });

    async function submit(event) {
        event.preventDefault();
        await onCreate({
            ...form,
            hours: Number(form.hours),
            project_id: form.project_id || null,
        });
        setForm({
            employee_id: '',
            project_id: '',
            timesheet_date: '',
            hours: '8',
            activity_summary: '',
            status: 'submitted',
        });
        setOpen(false);
    }

    return (
        <PanelShell
            title="Feuilles de temps"
            subtitle={`${items.length} ligne(s) · suivi des heures et validation`}
            statusFilter={statusFilter}
            statusOptions={[['submitted', 'Soumis'], ['approved', 'Approuves'], ['rejected', 'Rejetes'], ['draft', 'Brouillon']]}
            onStatusChange={onStatusChange}
            canCreate={canCreate}
            createOpen={open}
            onToggleCreate={() => setOpen((v) => !v)}
            createLabel="Saisir heures"
            form={(
                <form className="hr-inline-form" style={{ margin: 16 }} onSubmit={submit}>
                    <label>Employe
                        <select value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} required>
                            <option value="">Selectionner</option>
                            {employees.map((employee) => (
                                <option key={employee.id} value={employee.id}>
                                    {`${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.employee_code}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>Date
                        <input type="date" value={form.timesheet_date} onChange={(e) => setForm({ ...form, timesheet_date: e.target.value })} required />
                    </label>
                    <label>Heures
                        <input type="number" min="0.25" max="24" step="0.25" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} required />
                    </label>
                    <label>Projet
                        <select value={form.project_id} onChange={(e) => setForm({ ...form, project_id: e.target.value })}>
                            <option value="">Aucun</option>
                            {projects.map((project) => (
                                <option key={project.id} value={project.id}>{project.title}</option>
                            ))}
                        </select>
                    </label>
                    <label className="span-2">Activite
                        <textarea value={form.activity_summary} onChange={(e) => setForm({ ...form, activity_summary: e.target.value })} required rows={2} />
                    </label>
                    <div className="hr-inline-form-actions">
                        <Button loading={busy}>Enregistrer</Button>
                    </div>
                </form>
            )}
        >
            {items.length === 0 ? <EmptyState text="Aucune feuille de temps pour ce filtre." /> : (
                <div className="admin-directory-list">
                    {items.map((item) => (
                        <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                            <div className="admin-person-identity">
                                <b className="tone-agent">TM</b>
                                <div>
                                    <strong>{formatDate(item.timesheet_date)} · {item.hours ?? '—'} h</strong>
                                    <small>{employeeName(item)}</small>
                                </div>
                            </div>
                            <div className="admin-person-meta">
                                <span>{item.project?.title || 'Sans projet'}</span>
                                <small>Projet</small>
                            </div>
                            <div className="admin-person-meta">
                                <span>{item.activity_summary || '—'}</span>
                                <small>Activite</small>
                            </div>
                            <div className="admin-person-status">
                                <i className={`status-pill ${item.status === 'approved' ? 'success' : item.status === 'rejected' ? 'danger' : 'warning'}`}>
                                    {labelOf(item.status)}
                                </i>
                            </div>
                            <div className="table-actions registry-row-actions">
                                <button type="button" className="ghost-button button-sm" onClick={() => onOpenEmployee(item.employee || { id: item.employee_id })}>Fiche</button>
                                {canApprove && item.status === 'submitted' && (
                                    <>
                                        <button type="button" className="primary-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'approved')}>Approuver</button>
                                        <button type="button" className="danger-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'rejected')}>Rejeter</button>
                                    </>
                                )}
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </PanelShell>
    );
}

export function HrPayrollPanel({
    items = [],
    employees = [],
    canApprove,
    busy,
    statusFilter,
    onStatusChange,
    onCreate,
    onOpenEmployee,
}) {
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({
        employee_id: '',
        period: new Date().toISOString().slice(0, 7),
        gross_pay: '',
        deductions: '0',
        currency: 'USD',
        status: 'approved',
        notes: '',
    });

    async function submit(event) {
        event.preventDefault();
        const gross = Number(form.gross_pay);
        const deductions = Number(form.deductions || 0);
        await onCreate({
            employee_id: form.employee_id,
            period: form.period,
            gross_pay: gross,
            deductions,
            net_pay: Math.max(0, gross - deductions),
            currency: form.currency,
            status: form.status,
            notes: form.notes || null,
        });
        setForm({
            employee_id: '',
            period: new Date().toISOString().slice(0, 7),
            gross_pay: '',
            deductions: '0',
            currency: 'USD',
            status: 'approved',
            notes: '',
        });
        setOpen(false);
    }

    return (
        <PanelShell
            title="Paie"
            subtitle={`${items.length} periode(s) · remuneration et retenues`}
            statusFilter={statusFilter}
            statusOptions={[['approved', 'Approuve'], ['paid', 'Paye'], ['draft', 'Brouillon'], ['void', 'Annule']]}
            onStatusChange={onStatusChange}
            canCreate={canApprove}
            createOpen={open}
            onToggleCreate={() => setOpen((v) => !v)}
            createLabel="Saisir paie"
            form={(
                <form className="hr-inline-form" style={{ margin: 16 }} onSubmit={submit}>
                    <label>Employe
                        <select value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} required>
                            <option value="">Selectionner</option>
                            {employees.map((employee) => (
                                <option key={employee.id} value={employee.id}>
                                    {`${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.employee_code}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>Periode
                        <input value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} pattern="\d{4}-\d{2}" required />
                    </label>
                    <label>Brut
                        <input type="number" min="0" step="0.01" value={form.gross_pay} onChange={(e) => setForm({ ...form, gross_pay: e.target.value })} required />
                    </label>
                    <label>Retenues
                        <input type="number" min="0" step="0.01" value={form.deductions} onChange={(e) => setForm({ ...form, deductions: e.target.value })} />
                    </label>
                    <label>Devise
                        <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })}>
                            <option value="USD">USD</option>
                            <option value="CDF">CDF</option>
                        </select>
                    </label>
                    <label>Statut
                        <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                            <option value="draft">Brouillon</option>
                            <option value="approved">Approuve</option>
                            <option value="paid">Paye</option>
                        </select>
                    </label>
                    <div className="hr-inline-form-actions">
                        <Button loading={busy}>Enregistrer</Button>
                    </div>
                </form>
            )}
        >
            {items.length === 0 ? <EmptyState text="Aucune entree de paie pour ce filtre." /> : (
                <div className="admin-directory-list">
                    {items.map((item) => (
                        <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                            <div className="admin-person-identity">
                                <b className="tone-manager">PA</b>
                                <div>
                                    <strong>{item.period || 'Periode'}</strong>
                                    <small>{employeeName(item)}</small>
                                </div>
                            </div>
                            <div className="admin-person-meta">
                                <span>Brut {item.gross_pay ?? '—'}</span>
                                <small>Montant</small>
                            </div>
                            <div className="admin-person-meta">
                                <span>Net {item.net_pay ?? '—'} {item.currency || ''}</span>
                                <small>Net a payer</small>
                            </div>
                            <div className="admin-person-status">
                                <i className={`status-pill ${item.status === 'paid' || item.status === 'approved' ? 'success' : 'warning'}`}>
                                    {labelOf(item.status)}
                                </i>
                            </div>
                            <div className="table-actions registry-row-actions">
                                <button type="button" className="ghost-button button-sm" onClick={() => onOpenEmployee(item.employee || { id: item.employee_id })}>Fiche</button>
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </PanelShell>
    );
}

export function HrReviewsPanel({
    items = [],
    employees = [],
    canCreate,
    canApprove,
    busy,
    statusFilter,
    onStatusChange,
    onCreate,
    onUpdateStatus,
    onOpenEmployee,
}) {
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({
        employee_id: '',
        review_period: `${new Date().getFullYear()}-S1`,
        reviewer_name: '',
        score: '',
        strengths: '',
        improvement_plan: '',
        next_review_due_at: '',
        status: 'submitted',
    });

    async function submit(event) {
        event.preventDefault();
        await onCreate({
            employee_id: form.employee_id,
            review_period: form.review_period,
            reviewer_name: form.reviewer_name || null,
            score: form.score === '' ? null : Number(form.score),
            strengths: form.strengths || null,
            improvement_plan: form.improvement_plan || null,
            next_review_due_at: form.next_review_due_at || null,
            status: form.status,
        });
        setForm({
            employee_id: '',
            review_period: `${new Date().getFullYear()}-S1`,
            reviewer_name: '',
            score: '',
            strengths: '',
            improvement_plan: '',
            next_review_due_at: '',
            status: 'submitted',
        });
        setOpen(false);
    }

    return (
        <PanelShell
            title="Evaluations"
            subtitle={`${items.length} revue(s) · performance et plans d'amelioration`}
            statusFilter={statusFilter}
            statusOptions={[['submitted', 'Soumis'], ['approved', 'Approuves'], ['draft', 'Brouillon']]}
            onStatusChange={onStatusChange}
            canCreate={canCreate}
            createOpen={open}
            onToggleCreate={() => setOpen((v) => !v)}
            createLabel="Nouvelle evaluation"
            form={(
                <form className="hr-inline-form" style={{ margin: 16 }} onSubmit={submit}>
                    <label>Employe
                        <select value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} required>
                            <option value="">Selectionner</option>
                            {employees.map((employee) => (
                                <option key={employee.id} value={employee.id}>
                                    {`${employee.first_name || ''} ${employee.last_name || ''}`.trim() || employee.employee_code}
                                </option>
                            ))}
                        </select>
                    </label>
                    <label>Periode
                        <input value={form.review_period} onChange={(e) => setForm({ ...form, review_period: e.target.value })} required />
                    </label>
                    <label>Evaluateur
                        <input value={form.reviewer_name} onChange={(e) => setForm({ ...form, reviewer_name: e.target.value })} />
                    </label>
                    <label>Score (0-5)
                        <input type="number" min="0" max="5" step="0.1" value={form.score} onChange={(e) => setForm({ ...form, score: e.target.value })} />
                    </label>
                    <label className="span-2">Points forts
                        <textarea value={form.strengths} onChange={(e) => setForm({ ...form, strengths: e.target.value })} rows={2} />
                    </label>
                    <div className="hr-inline-form-actions">
                        <Button loading={busy}>Enregistrer</Button>
                    </div>
                </form>
            )}
        >
            {items.length === 0 ? <EmptyState text="Aucune evaluation pour ce filtre." /> : (
                <div className="admin-directory-list">
                    {items.map((item) => (
                        <article className="admin-person-row resource-record-row has-actions" key={item.id}>
                            <div className="admin-person-identity">
                                <b className="tone-agent">EV</b>
                                <div>
                                    <strong>{item.review_period || 'Evaluation'}</strong>
                                    <small>{employeeName(item)}</small>
                                </div>
                            </div>
                            <div className="admin-person-meta">
                                <span>Score {item.score ?? '—'}</span>
                                <small>{item.reviewer_name || '—'}</small>
                            </div>
                            <div className="admin-person-meta">
                                <span>{formatDate(item.next_review_due_at)}</span>
                                <small>Prochaine revue</small>
                            </div>
                            <div className="admin-person-status">
                                <i className={`status-pill ${item.status === 'approved' ? 'success' : 'warning'}`}>
                                    {labelOf(item.status)}
                                </i>
                            </div>
                            <div className="table-actions registry-row-actions">
                                <button type="button" className="ghost-button button-sm" onClick={() => onOpenEmployee(item.employee || { id: item.employee_id })}>Fiche</button>
                                {canApprove && item.status === 'submitted' && (
                                    <button type="button" className="primary-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'approved')}>Valider</button>
                                )}
                            </div>
                        </article>
                    ))}
                </div>
            )}
        </PanelShell>
    );
}
