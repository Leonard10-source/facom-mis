import { resolveRecordColumns } from '../../utils/recordColumns.jsx';

export function DataList({
    title = 'Donnees enregistrees',
    items = [],
    menuKey = 'default',
    columns = null,
    actions = null,
    toolbar = null,
    totalLabel = null,
    actionWidth = '140px',
}) {
    const resolvedColumns = columns || resolveRecordColumns(menuKey);
    const template = resolvedColumns.map((column) => column.width || '1fr').join(' ');
    const minWidth = Math.max(720, resolvedColumns.length * 140);
    const actionsColumn = actions ? ` ${actionWidth || '140px'}` : '';

    return (
        <section className="table-card registry-table">
            <div className="table-header">
                <div>
                    <h3>{title}</h3>
                    <small>{totalLabel || `${items.length} resultat(s)`}</small>
                </div>
                {toolbar}
            </div>

            {items.length === 0 ? (
                <p className="muted empty-table">Aucune donnee pour le moment.</p>
            ) : (
                <div className="data-table">
                    <div className="data-row table-head" style={{ gridTemplateColumns: `${template}${actionsColumn}`, minWidth }}>
                        {resolvedColumns.map((column) => <span key={column.key}>{column.label}</span>)}
                        {actions ? <span>Actions</span> : null}
                    </div>
                    {items.map((item) => (
                        <div
                            className="data-row"
                            key={item.id || `${item.code || item.email || item.title}-${resolvedColumns[0].key}`}
                            style={{ gridTemplateColumns: `${template}${actionsColumn}`, minWidth }}
                        >
                            {resolvedColumns.map((column) => (
                                <span key={column.key} className={`col-${column.key}`}>
                                    {column.render(item)}
                                </span>
                            ))}
                            {actions ? <span className="table-actions">{actions(item)}</span> : null}
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}
