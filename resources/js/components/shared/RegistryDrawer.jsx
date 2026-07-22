import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { displayRecordTitle } from '../../utils/permissions';

function toInputValue(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'boolean') return value ? '1' : '0';
    if (typeof value === 'object') return '';
    return String(value);
}

function formatDate(value) {
    if (!value) return '—';
    return String(value).slice(0, 10);
}

export function RegistryDrawer({
    open,
    record,
    editing,
    fields = [],
    locations = [],
    projects = [],
    canEdit = false,
    canApprove = false,
    submitting = false,
    validating = false,
    title,
    onClose,
    onEdit,
    onCancelEdit,
    onSave,
    onDownload,
    onValidate,
}) {
    const [form, setForm] = useState({});
    const [comments, setComments] = useState('');

    useEffect(() => {
        if (!record) return;
        const next = {};
        (fields.length ? fields.map((f) => f.name) : Object.keys(record)).forEach((key) => {
            if (['id', 'created_at', 'updated_at', 'deleted_at', 'created_by', 'updated_by', 'location', 'project', 'folder', 'validations'].includes(key)) return;
            if (typeof record[key] === 'object' && record[key] !== null) return;
            next[key] = toInputValue(record[key]);
        });
        setForm(next);
        setComments('');
    }, [record, fields, editing]);

    if (!open || !record) return null;

    const heading = title || displayRecordTitle(record);
    const isPendingDocument = Boolean(onValidate) && record.validation_status === 'pending';
    const validations = Array.isArray(record.validations) ? record.validations : [];

    function fieldOptions(field) {
        if (field.type === 'location') return locations.map((location) => [location.id, location.name]);
        if (field.type === 'project') return projects.map((project) => [project.id, project.title]);
        return field.options || [];
    }

    async function submit(event) {
        event.preventDefault();
        const payload = { ...form };
        Object.keys(payload).forEach((key) => {
            if (payload[key] === '') payload[key] = null;
        });
        await onSave(payload);
    }

    const viewEntries = Object.entries(record)
        .filter(([key, value]) => !['location', 'project', 'folder', 'validations', 'metrics', 'payload', 'file_path'].includes(key)
            && (['string', 'number', 'boolean'].includes(typeof value) || value === null))
        .slice(0, 28);

    return (
        <div className="drawer-backdrop" onClick={onClose} role="presentation">
            <aside className="record-drawer record-drawer-wide" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={heading}>
                <div className="drawer-header">
                    <div>
                        <p className="eyebrow">{editing ? 'Edition' : 'Fiche'}</p>
                        <h3>{heading}</h3>
                        {record.reference && <small className="drawer-subtitle">{record.reference}</small>}
                    </div>
                    <div className="drawer-header-actions">
                        {!editing && onDownload && (
                            <Button type="button" variant="ghost" size="sm" onClick={() => onDownload(record)}>Telecharger</Button>
                        )}
                        {!editing && canEdit && (
                            <Button type="button" variant="ghost" size="sm" onClick={onEdit}>Modifier</Button>
                        )}
                        <Button type="button" variant="ghost" size="sm" onClick={onClose}>Fermer</Button>
                    </div>
                </div>

                {editing ? (
                    <form className="drawer-edit-form" onSubmit={submit}>
                        <div className="drawer-edit-grid">
                            {(fields.length ? fields : Object.keys(form).map((name) => ({ name, label: name.replaceAll('_', ' '), type: 'text' }))).map((field) => {
                                const name = field.name;
                                const label = field.label || name.replaceAll('_', ' ');
                                if (field.type === 'textarea') {
                                    return (
                                        <label key={name} htmlFor={`reg-${name}`} className="span-2">{label}
                                            <textarea id={`reg-${name}`} value={form[name] || ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
                                        </label>
                                    );
                                }
                                if (['select', 'location', 'project', 'status', 'gender'].includes(field.type)) {
                                    return (
                                        <label key={name} htmlFor={`reg-${name}`}>{label}
                                            <select id={`reg-${name}`} value={form[name] || ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })}>
                                                <option value="">Selectionner</option>
                                                {fieldOptions(field).map(([value, optionLabel]) => (
                                                    <option key={value} value={value}>{optionLabel}</option>
                                                ))}
                                            </select>
                                        </label>
                                    );
                                }
                                return (
                                    <label key={name} htmlFor={`reg-${name}`}>{label}
                                        <input
                                            id={`reg-${name}`}
                                            type={field.type === 'email' ? 'email' : field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                                            value={form[name] || ''}
                                            onChange={(e) => setForm({ ...form, [name]: e.target.value })}
                                        />
                                    </label>
                                );
                            })}
                        </div>
                        <div className="drawer-actions">
                            <Button type="button" variant="ghost" onClick={onCancelEdit} disabled={submitting}>Annuler</Button>
                            <Button loading={submitting}>Enregistrer</Button>
                        </div>
                    </form>
                ) : (
                    <div className="drawer-body">
                        <div className="drawer-grid">
                            {viewEntries.map(([key, value]) => (
                                <div key={key}>
                                    <small>{key.replaceAll('_', ' ')}</small>
                                    <strong>{value === null || value === '' ? '—' : String(value)}</strong>
                                </div>
                            ))}
                            {record.folder?.name && (
                                <div>
                                    <small>dossier</small>
                                    <strong>{record.folder.name}</strong>
                                </div>
                            )}
                            {record.location?.name && (
                                <div>
                                    <small>localisation</small>
                                    <strong>{record.location.name}</strong>
                                </div>
                            )}
                            {record.project?.title && (
                                <div>
                                    <small>projet</small>
                                    <strong>{record.project.title}</strong>
                                </div>
                            )}
                        </div>

                        {canApprove && isPendingDocument && (
                            <section className="drawer-relation ged-validate-panel">
                                <div className="drawer-relation-head">
                                    <h4>Validation GED</h4>
                                    <span>pending</span>
                                </div>
                                <label htmlFor="ged-validate-comments">Commentaire
                                    <textarea
                                        id="ged-validate-comments"
                                        rows={2}
                                        value={comments}
                                        onChange={(e) => setComments(e.target.value)}
                                        placeholder="Motif ou observation (optionnel)"
                                    />
                                </label>
                                <div className="hr-item-card-actions" style={{ marginTop: 10 }}>
                                    <button type="button" className="primary-button button-sm" disabled={validating} onClick={() => onValidate(record, 'validated', comments)}>Valider</button>
                                    <button type="button" className="danger-button button-sm" disabled={validating} onClick={() => onValidate(record, 'rejected', comments)}>Rejeter</button>
                                    <button type="button" className="ghost-button button-sm" disabled={validating} onClick={() => onValidate(record, 'archived', comments)}>Archiver</button>
                                </div>
                            </section>
                        )}

                        {validations.length > 0 && (
                            <section className="drawer-relation">
                                <div className="drawer-relation-head">
                                    <h4>Historique validations</h4>
                                    <span>{validations.length}</span>
                                </div>
                                <ul>
                                    {validations.slice(0, 8).map((item) => (
                                        <li key={item.id}>
                                            {item.decision || '—'} · {formatDate(item.validated_at)}
                                            {(item.validator?.name || item.validator?.email) ? ` · ${item.validator.name || item.validator.email}` : ''}
                                            {item.comments ? ` — ${item.comments}` : ''}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}
                    </div>
                )}
            </aside>
        </div>
    );
}
