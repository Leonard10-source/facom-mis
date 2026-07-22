export const emptyFilters = {
    search: '',
    status: '',
    location_id: '',
    project_id: '',
    date_from: '',
    date_to: '',
    sort_by: 'created_at',
    sort_order: 'desc',
};

export function AdvancedFilters({
    filters,
    setFilters,
    onReset,
    locations = [],
    projects = [],
    records = [],
    showSort = false,
}) {
    const statusOptions = Array.from(new Set(records
        .flatMap((record) => [record.status, record.consent_status, record.priority, record.severity, record.workflow_status])
        .filter(Boolean)));

    const knownStatuses = ['active', 'inactive', 'terminated', 'draft', 'submitted', 'approved', 'open', 'closed', ...statusOptions];
    const uniqueStatuses = Array.from(new Set(knownStatuses));

    return (
        <section className="advanced-filter-panel">
            <div className="filter-title">
                <div>
                    <p className="eyebrow">Filtres avances</p>
                    <h3>Affiner les donnees</h3>
                </div>
                <button className="ghost-button button-sm" type="button" onClick={onReset}>Reinitialiser</button>
            </div>
            <div className="advanced-filter-grid">
                <label htmlFor="filter-search">Recherche globale
                    <input id="filter-search" value={filters.search || ''} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder="Nom, code, reference..." />
                </label>
                <label htmlFor="filter-status">Statut / priorite
                    <select id="filter-status" value={filters.status || ''} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
                        <option value="">Tous</option>
                        {uniqueStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                </label>
                <label htmlFor="filter-location">Localisation
                    <select id="filter-location" value={filters.location_id || ''} onChange={(e) => setFilters({ ...filters, location_id: e.target.value })}>
                        <option value="">Toutes</option>
                        {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                    </select>
                </label>
                <label htmlFor="filter-project">Projet
                    <select id="filter-project" value={filters.project_id || ''} onChange={(e) => setFilters({ ...filters, project_id: e.target.value })}>
                        <option value="">Tous</option>
                        {projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
                    </select>
                </label>
                <label htmlFor="filter-from">Date debut
                    <input id="filter-from" type="date" value={filters.date_from || ''} onChange={(e) => setFilters({ ...filters, date_from: e.target.value })} />
                </label>
                <label htmlFor="filter-to">Date fin
                    <input id="filter-to" type="date" value={filters.date_to || ''} onChange={(e) => setFilters({ ...filters, date_to: e.target.value })} />
                </label>
                {showSort && (
                    <>
                        <label htmlFor="filter-sort-by">Trier par
                            <select id="filter-sort-by" value={filters.sort_by || 'created_at'} onChange={(e) => setFilters({ ...filters, sort_by: e.target.value })}>
                                <option value="created_at">Date creation</option>
                                <option value="updated_at">Date mise a jour</option>
                                <option value="status">Statut</option>
                                <option value="first_name">Prenom</option>
                                <option value="last_name">Nom</option>
                                <option value="title">Titre</option>
                                <option value="code">Code</option>
                                <option value="employee_code">Code employe</option>
                            </select>
                        </label>
                        <label htmlFor="filter-sort-order">Ordre
                            <select id="filter-sort-order" value={filters.sort_order || 'desc'} onChange={(e) => setFilters({ ...filters, sort_order: e.target.value })}>
                                <option value="desc">Descendant</option>
                                <option value="asc">Ascendant</option>
                            </select>
                        </label>
                    </>
                )}
            </div>
        </section>
    );
}
