import { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { displayRecordTitle } from '../../utils/permissions';

const TABS = [
    { id: 'fiche', label: 'Fiche' },
    { id: 'contracts', label: 'Contrats' },
    { id: 'leaves', label: 'Conges' },
    { id: 'timesheets', label: 'Temps' },
    { id: 'payroll', label: 'Paie' },
    { id: 'reviews', label: 'Evaluations' },
];

const STATUS_LABELS = {
    active: 'Actif',
    inactive: 'Inactif',
    terminated: 'Termine',
    draft: 'Brouillon',
    submitted: 'Soumis',
    validated: 'Valide',
    approved: 'Approuve',
    rejected: 'Rejete',
    archived: 'Archive',
    expired: 'Expire',
    paid: 'Paye',
    void: 'Annule',
};

function toDateInput(value) {
    if (!value) return '';
    return String(value).slice(0, 10);
}

function formatDate(value) {
    const date = toDateInput(value);
    return date || '—';
}

function labelOf(value) {
    return STATUS_LABELS[value] || value || '—';
}

export function employeeToForm(employee = {}) {
    return {
        first_name: employee.first_name || '',
        last_name: employee.last_name || '',
        employee_code: employee.employee_code || '',
        email: employee.email || '',
        phone: employee.phone || '',
        gender: employee.gender || '',
        birth_date: toDateInput(employee.birth_date),
        nationality: employee.nationality || '',
        address: employee.address || '',
        job_title: employee.job_title || '',
        department: employee.department || '',
        supervisor_name: employee.supervisor_name || '',
        hire_date: toDateInput(employee.hire_date),
        emergency_contact_name: employee.emergency_contact_name || '',
        emergency_contact_phone: employee.emergency_contact_phone || '',
        location_id: employee.location_id || '',
        project_id: employee.project_id || '',
        status: employee.status || 'active',
    };
}

function Field({ label, value }) {
    return (
        <div>
            <small>{label}</small>
            <strong>{value === null || value === undefined || value === '' ? '—' : String(value)}</strong>
        </div>
    );
}

function EmployeeView({ employee }) {
    return (
        <div className="drawer-body">
            <section className="drawer-section">
                <h4>Identite</h4>
                <div className="drawer-grid">
                    <Field label="Code" value={employee.employee_code} />
                    <Field label="Prenom" value={employee.first_name} />
                    <Field label="Nom" value={employee.last_name} />
                    <Field label="Genre" value={employee.gender} />
                    <Field label="Naissance" value={formatDate(employee.birth_date)} />
                    <Field label="Nationalite" value={employee.nationality} />
                    <Field label="Statut" value={labelOf(employee.status)} />
                </div>
            </section>

            <section className="drawer-section">
                <h4>Contact</h4>
                <div className="drawer-grid">
                    <Field label="Email" value={employee.email} />
                    <Field label="Telephone" value={employee.phone} />
                    <Field label="Adresse" value={employee.address} />
                    <Field label="Contact urgence" value={employee.emergency_contact_name} />
                    <Field label="Tel. urgence" value={employee.emergency_contact_phone} />
                </div>
            </section>

            <section className="drawer-section">
                <h4>Affectation</h4>
                <div className="drawer-grid">
                    <Field label="Fonction" value={employee.job_title} />
                    <Field label="Departement" value={employee.department} />
                    <Field label="Superviseur" value={employee.supervisor_name} />
                    <Field label="Embauche" value={formatDate(employee.hire_date)} />
                    <Field label="Localisation" value={employee.location?.name} />
                    <Field label="Projet" value={employee.project?.title} />
                </div>
            </section>
        </div>
    );
}

function EmployeeEditForm({
    fields,
    locations,
    projects,
    record,
    submitting,
    onCancel,
    onSubmit,
}) {
    const [form, setForm] = useState(() => employeeToForm(record));

    useEffect(() => {
        setForm(employeeToForm(record));
    }, [record?.id]);

    function fieldOptions(type) {
        if (type === 'location') return locations.map((location) => [location.id, location.name]);
        if (type === 'project') return projects.map((project) => [project.id, project.title]);
        if (type === 'status') return [['active', 'Actif'], ['inactive', 'Inactif'], ['terminated', 'Termine']];
        if (type === 'gender') return [['F', 'Feminin'], ['M', 'Masculin'], ['Autre', 'Autre']];
        return [];
    }

    async function submit(event) {
        event.preventDefault();
        await onSubmit(form);
    }

    return (
        <form className="drawer-edit-form" onSubmit={submit}>
            <div className="drawer-edit-grid">
                {fields.map(([name, label, type = 'text', required = false]) => {
                    if (type === 'textarea') {
                        return (
                            <label key={name} htmlFor={`edit-${name}`} className="span-2">{label}
                                <textarea id={`edit-${name}`} value={form[name] || ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} required={required} />
                            </label>
                        );
                    }

                    if (['location', 'project', 'status', 'gender'].includes(type)) {
                        return (
                            <label key={name} htmlFor={`edit-${name}`}>{label}
                                <select id={`edit-${name}`} value={form[name] || ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} required={required}>
                                    <option value="">Selectionner</option>
                                    {fieldOptions(type).map(([value, optionLabel]) => (
                                        <option key={value} value={value}>{optionLabel}</option>
                                    ))}
                                </select>
                            </label>
                        );
                    }

                    return (
                        <label key={name} htmlFor={`edit-${name}`}>{label}
                            <input
                                id={`edit-${name}`}
                                type={type === 'email' ? 'email' : type === 'date' ? 'date' : type === 'number' ? 'number' : 'text'}
                                value={form[name] || ''}
                                onChange={(e) => setForm({ ...form, [name]: e.target.value })}
                                required={required}
                            />
                        </label>
                    );
                })}
            </div>
            <div className="drawer-actions">
                <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting}>Annuler</Button>
                <Button loading={submitting}>Enregistrer</Button>
            </div>
        </form>
    );
}

function ItemCard({ title, meta, actions = null, children = null }) {
    return (
        <article className="hr-item-card">
            <div className="hr-item-card-head">
                <div>
                    <strong>{title}</strong>
                    {meta && <small>{meta}</small>}
                </div>
                {actions && <div className="hr-item-card-actions">{actions}</div>}
            </div>
            {children}
        </article>
    );
}

function ContractsPanel({
    employee,
    canCreate,
    canUpdate,
    busy,
    onCreate,
    onUpdateStatus,
}) {
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({
        contract_type: 'CDD',
        start_date: '',
        end_date: '',
        salary_amount: '',
        currency: 'USD',
        status: 'active',
    });
    const items = employee.contracts || [];

    async function submit(event) {
        event.preventDefault();
        await onCreate({
            ...form,
            employee_id: employee.id,
            salary_amount: form.salary_amount === '' ? null : Number(form.salary_amount),
            end_date: form.end_date || null,
        });
        setForm({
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
        <div className="hr-panel">
            <div className="hr-panel-toolbar">
                <div>
                    <strong>Contrats</strong>
                    <small>{items.length} enregistrement(s)</small>
                </div>
                {canCreate && (
                    <Button type="button" size="sm" variant={open ? 'ghost' : 'primary'} onClick={() => setOpen((v) => !v)}>
                        {open ? 'Fermer' : 'Nouveau contrat'}
                    </Button>
                )}
            </div>

            {open && (
                <form className="hr-inline-form" onSubmit={submit}>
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
                    <label>Statut
                        <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                            <option value="draft">Brouillon</option>
                            <option value="active">Actif</option>
                            <option value="expired">Expire</option>
                            <option value="terminated">Termine</option>
                        </select>
                    </label>
                    <div className="hr-inline-form-actions">
                        <Button loading={busy}>Enregistrer</Button>
                    </div>
                </form>
            )}

            {items.length === 0 ? (
                <p className="muted">Aucun contrat pour cet employe.</p>
            ) : (
                <div className="hr-item-list">
                    {items.map((item) => (
                        <ItemCard
                            key={item.id}
                            title={item.contract_type || 'Contrat'}
                            meta={`${formatDate(item.start_date)} → ${formatDate(item.end_date)} · ${item.salary_amount ?? '—'} ${item.currency || ''} · ${labelOf(item.status)}`}
                            actions={(
                                <>
                                    {canUpdate && item.status !== 'active' && (
                                        <button type="button" className="ghost-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'active')}>Activer</button>
                                    )}
                                    {canUpdate && item.status === 'active' && (
                                        <button type="button" className="danger-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'terminated')}>Resilier</button>
                                    )}
                                </>
                            )}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

function LeavesPanel({
    employee,
    canCreate,
    canApprove,
    busy,
    onCreate,
    onUpdateStatus,
}) {
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({
        leave_type: 'Annuel',
        starts_at: '',
        ends_at: '',
        reason: '',
        workflow_status: 'submitted',
    });
    const items = employee.leaves || [];

    async function submit(event) {
        event.preventDefault();
        await onCreate({
            ...form,
            employee_id: employee.id,
            reason: form.reason || null,
        });
        setForm({
            leave_type: 'Annuel',
            starts_at: '',
            ends_at: '',
            reason: '',
            workflow_status: 'submitted',
        });
        setOpen(false);
    }

    return (
        <div className="hr-panel">
            <div className="hr-panel-toolbar">
                <div>
                    <strong>Conges</strong>
                    <small>{items.length} demande(s)</small>
                </div>
                {canCreate && (
                    <Button type="button" size="sm" variant={open ? 'ghost' : 'primary'} onClick={() => setOpen((v) => !v)}>
                        {open ? 'Fermer' : 'Nouvelle demande'}
                    </Button>
                )}
            </div>

            {open && (
                <form className="hr-inline-form" onSubmit={submit}>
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
                    <label>Statut initial
                        <select value={form.workflow_status} onChange={(e) => setForm({ ...form, workflow_status: e.target.value })}>
                            <option value="draft">Brouillon</option>
                            <option value="submitted">Soumis</option>
                        </select>
                    </label>
                    <label className="span-2">Motif
                        <textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} rows={2} />
                    </label>
                    <div className="hr-inline-form-actions">
                        <Button loading={busy}>Soumettre</Button>
                    </div>
                </form>
            )}

            {items.length === 0 ? (
                <p className="muted">Aucune demande de conge.</p>
            ) : (
                <div className="hr-item-list">
                    {items.map((item) => (
                        <ItemCard
                            key={item.id}
                            title={item.leave_type || 'Conge'}
                            meta={`${formatDate(item.starts_at)} → ${formatDate(item.ends_at)} · ${labelOf(item.workflow_status)}`}
                            actions={canApprove && ['submitted', 'validated'].includes(item.workflow_status) ? (
                                <>
                                    <button type="button" className="primary-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'approved')}>Approuver</button>
                                    <button type="button" className="danger-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'rejected')}>Rejeter</button>
                                </>
                            ) : null}
                        >
                            {item.reason && <p className="muted">{item.reason}</p>}
                        </ItemCard>
                    ))}
                </div>
            )}
        </div>
    );
}

function TimesheetsPanel({
    employee,
    projects,
    canCreate,
    canApprove,
    busy,
    onCreate,
    onUpdateStatus,
}) {
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({
        timesheet_date: '',
        hours: '8',
        project_id: '',
        activity_summary: '',
        status: 'submitted',
    });
    const items = employee.timesheets || [];

    async function submit(event) {
        event.preventDefault();
        await onCreate({
            ...form,
            employee_id: employee.id,
            hours: Number(form.hours),
            project_id: form.project_id || null,
        });
        setForm({
            timesheet_date: '',
            hours: '8',
            project_id: '',
            activity_summary: '',
            status: 'submitted',
        });
        setOpen(false);
    }

    return (
        <div className="hr-panel">
            <div className="hr-panel-toolbar">
                <div>
                    <strong>Feuilles de temps</strong>
                    <small>{items.length} ligne(s)</small>
                </div>
                {canCreate && (
                    <Button type="button" size="sm" variant={open ? 'ghost' : 'primary'} onClick={() => setOpen((v) => !v)}>
                        {open ? 'Fermer' : 'Saisir heures'}
                    </Button>
                )}
            </div>

            {open && (
                <form className="hr-inline-form" onSubmit={submit}>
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
                    <label>Statut
                        <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                            <option value="draft">Brouillon</option>
                            <option value="submitted">Soumis</option>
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

            {items.length === 0 ? (
                <p className="muted">Aucune feuille de temps.</p>
            ) : (
                <div className="hr-item-list">
                    {items.map((item) => (
                        <ItemCard
                            key={item.id}
                            title={`${formatDate(item.timesheet_date)} · ${item.hours ?? '—'} h`}
                            meta={`${item.project?.title || 'Sans projet'} · ${labelOf(item.status)}`}
                            actions={canApprove && item.status === 'submitted' ? (
                                <>
                                    <button type="button" className="primary-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'approved')}>Approuver</button>
                                    <button type="button" className="danger-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'rejected')}>Rejeter</button>
                                </>
                            ) : null}
                        >
                            {item.activity_summary && <p className="muted">{item.activity_summary}</p>}
                        </ItemCard>
                    ))}
                </div>
            )}
        </div>
    );
}

function PayrollPanel({
    employee,
    canApprove,
    busy,
    onCreate,
}) {
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({
        period: new Date().toISOString().slice(0, 7),
        gross_pay: '',
        deductions: '0',
        currency: 'USD',
        status: 'approved',
        notes: '',
    });
    const items = employee.payroll_entries || [];

    async function submit(event) {
        event.preventDefault();
        const gross = Number(form.gross_pay);
        const deductions = Number(form.deductions || 0);
        await onCreate({
            employee_id: employee.id,
            period: form.period,
            gross_pay: gross,
            deductions,
            net_pay: Math.max(0, gross - deductions),
            currency: form.currency,
            status: form.status,
            notes: form.notes || null,
        });
        setForm({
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
        <div className="hr-panel">
            <div className="hr-panel-toolbar">
                <div>
                    <strong>Paie</strong>
                    <small>{items.length} periode(s)</small>
                </div>
                {canApprove && (
                    <Button type="button" size="sm" variant={open ? 'ghost' : 'primary'} onClick={() => setOpen((v) => !v)}>
                        {open ? 'Fermer' : 'Saisir paie'}
                    </Button>
                )}
            </div>

            {open && (
                <form className="hr-inline-form" onSubmit={submit}>
                    <label>Periode (AAAA-MM)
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
                    <label className="span-2">Notes
                        <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} />
                    </label>
                    <div className="hr-inline-form-actions">
                        <Button loading={busy}>Enregistrer</Button>
                    </div>
                </form>
            )}

            {items.length === 0 ? (
                <p className="muted">Aucune entree de paie.</p>
            ) : (
                <div className="hr-item-list">
                    {items.map((item) => (
                        <ItemCard
                            key={item.id}
                            title={item.period || 'Periode'}
                            meta={`Brut ${item.gross_pay ?? '—'} · Net ${item.net_pay ?? '—'} ${item.currency || ''} · ${labelOf(item.status)}`}
                        >
                            {item.notes && <p className="muted">{item.notes}</p>}
                        </ItemCard>
                    ))}
                </div>
            )}
        </div>
    );
}

function ReviewsPanel({
    employee,
    canCreate,
    canApprove,
    busy,
    onCreate,
    onUpdateStatus,
}) {
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({
        review_period: `${new Date().getFullYear()}-S1`,
        reviewer_name: '',
        score: '',
        strengths: '',
        improvement_plan: '',
        next_review_due_at: '',
        status: 'submitted',
    });
    const items = employee.performance_reviews || [];

    async function submit(event) {
        event.preventDefault();
        await onCreate({
            employee_id: employee.id,
            review_period: form.review_period,
            reviewer_name: form.reviewer_name || null,
            score: form.score === '' ? null : Number(form.score),
            strengths: form.strengths || null,
            improvement_plan: form.improvement_plan || null,
            next_review_due_at: form.next_review_due_at || null,
            status: form.status,
        });
        setForm({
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
        <div className="hr-panel">
            <div className="hr-panel-toolbar">
                <div>
                    <strong>Evaluations</strong>
                    <small>{items.length} revue(s)</small>
                </div>
                {canCreate && (
                    <Button type="button" size="sm" variant={open ? 'ghost' : 'primary'} onClick={() => setOpen((v) => !v)}>
                        {open ? 'Fermer' : 'Nouvelle evaluation'}
                    </Button>
                )}
            </div>

            {open && (
                <form className="hr-inline-form" onSubmit={submit}>
                    <label>Periode
                        <input value={form.review_period} onChange={(e) => setForm({ ...form, review_period: e.target.value })} required />
                    </label>
                    <label>Evaluateur
                        <input value={form.reviewer_name} onChange={(e) => setForm({ ...form, reviewer_name: e.target.value })} />
                    </label>
                    <label>Score (0-5)
                        <input type="number" min="0" max="5" step="0.1" value={form.score} onChange={(e) => setForm({ ...form, score: e.target.value })} />
                    </label>
                    <label>Prochaine revue
                        <input type="date" value={form.next_review_due_at} onChange={(e) => setForm({ ...form, next_review_due_at: e.target.value })} />
                    </label>
                    <label className="span-2">Points forts
                        <textarea value={form.strengths} onChange={(e) => setForm({ ...form, strengths: e.target.value })} rows={2} />
                    </label>
                    <label className="span-2">Plan d'amelioration
                        <textarea value={form.improvement_plan} onChange={(e) => setForm({ ...form, improvement_plan: e.target.value })} rows={2} />
                    </label>
                    <div className="hr-inline-form-actions">
                        <Button loading={busy}>Enregistrer</Button>
                    </div>
                </form>
            )}

            {items.length === 0 ? (
                <p className="muted">Aucune evaluation.</p>
            ) : (
                <div className="hr-item-list">
                    {items.map((item) => (
                        <ItemCard
                            key={item.id}
                            title={item.review_period || 'Evaluation'}
                            meta={`Score ${item.score ?? '—'} · ${item.reviewer_name || '—'} · ${labelOf(item.status)}`}
                            actions={canApprove && item.status === 'submitted' ? (
                                <button type="button" className="primary-button button-sm" disabled={busy} onClick={() => onUpdateStatus(item, 'approved')}>Valider</button>
                            ) : null}
                        >
                            {item.strengths && <p className="muted"><strong>Forces :</strong> {item.strengths}</p>}
                            {item.improvement_plan && <p className="muted"><strong>Amelioration :</strong> {item.improvement_plan}</p>}
                            {item.next_review_due_at && <p className="muted">Prochaine revue : {formatDate(item.next_review_due_at)}</p>}
                        </ItemCard>
                    ))}
                </div>
            )}
        </div>
    );
}

export function HrEmployeeDrawer({
    open,
    employee,
    loading,
    editing,
    canEdit,
    canCreate = false,
    canApprove = false,
    fields,
    locations,
    projects,
    submitting,
    hrBusy = false,
    onClose,
    onEdit,
    onCancelEdit,
    onSave,
    onCreateContract,
    onUpdateContractStatus,
    onCreateLeave,
    onUpdateLeaveStatus,
    onCreateTimesheet,
    onUpdateTimesheetStatus,
    onCreatePayroll,
    onCreateReview,
    onUpdateReviewStatus,
}) {
    const [tab, setTab] = useState('fiche');

    useEffect(() => {
        if (open) setTab('fiche');
    }, [open, employee?.id]);

    const title = displayRecordTitle(employee?.preview || employee || {});
    const record = employee?.preview && loading ? employee.preview : employee;

    const counts = useMemo(() => ({
        contracts: record?.contracts?.length || 0,
        leaves: record?.leaves?.length || 0,
        timesheets: record?.timesheets?.length || 0,
        payroll: record?.payroll_entries?.length || 0,
        reviews: record?.performance_reviews?.length || 0,
    }), [record]);

    if (!open) return null;

    return (
        <div className="drawer-backdrop" onClick={onClose} role="presentation">
            <aside className="record-drawer record-drawer-wide" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
                <div className="drawer-header">
                    <div>
                        <p className="eyebrow">{editing ? 'Edition employe' : 'Fiche employe'}</p>
                        <h3>{title}</h3>
                        {!loading && record?.employee_code && <small className="drawer-subtitle">{record.employee_code}</small>}
                    </div>
                    <div className="drawer-header-actions">
                        {!editing && canEdit && record && !loading && tab === 'fiche' && (
                            <Button type="button" variant="ghost" size="sm" onClick={onEdit}>Modifier</Button>
                        )}
                        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
                    </div>
                </div>

                {loading && <p className="loading">Chargement de la fiche...</p>}

                {!loading && record && !editing && (
                    <nav className="hr-drawer-tabs" aria-label="Sections RH employe">
                        {TABS.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                className={tab === item.id ? 'active' : undefined}
                                onClick={() => setTab(item.id)}
                            >
                                {item.label}
                                {item.id !== 'fiche' && (
                                    <span>
                                        {item.id === 'contracts' && counts.contracts}
                                        {item.id === 'leaves' && counts.leaves}
                                        {item.id === 'timesheets' && counts.timesheets}
                                        {item.id === 'payroll' && counts.payroll}
                                        {item.id === 'reviews' && counts.reviews}
                                    </span>
                                )}
                            </button>
                        ))}
                    </nav>
                )}

                {!loading && record && editing && (
                    <EmployeeEditForm
                        fields={fields}
                        locations={locations}
                        projects={projects}
                        record={record}
                        submitting={submitting}
                        onCancel={onCancelEdit}
                        onSubmit={onSave}
                    />
                )}

                {!loading && record && !editing && tab === 'fiche' && <EmployeeView employee={record} />}
                {!loading && record && !editing && tab === 'contracts' && (
                    <ContractsPanel
                        employee={record}
                        canCreate={canCreate}
                        canUpdate={canEdit}
                        busy={hrBusy}
                        onCreate={onCreateContract}
                        onUpdateStatus={onUpdateContractStatus}
                    />
                )}
                {!loading && record && !editing && tab === 'leaves' && (
                    <LeavesPanel
                        employee={record}
                        canCreate={canCreate}
                        canApprove={canApprove}
                        busy={hrBusy}
                        onCreate={onCreateLeave}
                        onUpdateStatus={onUpdateLeaveStatus}
                    />
                )}
                {!loading && record && !editing && tab === 'timesheets' && (
                    <TimesheetsPanel
                        employee={record}
                        projects={projects}
                        canCreate={canCreate}
                        canApprove={canApprove}
                        busy={hrBusy}
                        onCreate={onCreateTimesheet}
                        onUpdateStatus={onUpdateTimesheetStatus}
                    />
                )}
                {!loading && record && !editing && tab === 'payroll' && (
                    <PayrollPanel
                        employee={record}
                        canApprove={canApprove}
                        busy={hrBusy}
                        onCreate={onCreatePayroll}
                    />
                )}
                {!loading && record && !editing && tab === 'reviews' && (
                    <ReviewsPanel
                        employee={record}
                        canCreate={canCreate}
                        canApprove={canApprove}
                        busy={hrBusy}
                        onCreate={onCreateReview}
                        onUpdateStatus={onUpdateReviewStatus}
                    />
                )}
            </aside>
        </div>
    );
}
