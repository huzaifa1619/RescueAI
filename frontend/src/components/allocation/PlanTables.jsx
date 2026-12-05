import { useRef, useState } from 'react'
import { Ambulance, Hospital, ListOrdered, MapPinned, X } from 'lucide-react'
import { Link } from 'react-router'
import Panel from '../command/Panel.jsx'
import { eligibilityNames } from '../reasoning/presentation.js'
import { priorityLevels, victimRows } from './presentation.js'

function MapFocus({ id, type, source }) {
  if (!source.scenario_id) return null
  return <Link className="command-button" to="/simulation" aria-label={`Focus Map on ${id}`}
    state={{ focus: { id, type, scenario_id: source.scenario_id, revision: source.revision, allocation: true } }}>
    <MapPinned size={14} aria-hidden="true" /> Focus Map
  </Link>
}

function CapacityBar({ used, capacity, label }) {
  return <progress className="allocation-capacity" aria-label={label} aria-valuetext={`${used} of ${capacity} planned`}
    max={Math.max(capacity, 1)} value={used} />
}

function ExplanationDialog({ dialog, selected, source, constraints }) {
  return (
    <dialog ref={dialog} className="reason-dialog allocation-dialog" aria-label="Assignment explanation">
      <header>
        <h2>{selected?.id} · Assignment explanation</h2>
        <button type="button" className="icon-button" aria-label="Close allocation explanation"
          onClick={() => dialog.current.close()}><X size={17} /></button>
      </header>
      {selected && <div className="reason-dialog-content">
        {selected.intro && <p>{selected.intro}</p>}
        <ul className="reason-proof">
          {selected.entries.map((item) => <li key={item.victim_id}>
            <strong>{item.victim_id} · {item.priority}</strong>
            {item.assigned && <span>{item.ambulance_id} → {item.hospital_id}</span>}
            <p>{item.assigned ? item.explanation : item.reason}</p>
            {item.assigned && item.checks.length > 0 && <ul className="allocation-check-list">
              {item.checks.map((id) => <li key={id}>{id} {constraints?.find((constraint) => constraint.id === id)?.name}</li>)}
            </ul>}
          </li>)}
        </ul>
        <div className="allocation-actions"><MapFocus id={selected.id} type={selected.type} source={source} /></div>
      </div>}
    </dialog>
  )
}

export function AllocationResources({ vehicles, hospitals, source, constraints }) {
  const [selected, setSelected] = useState(null)
  const dialog = useRef(null)
  const assignments = source.assignments ?? []
  return (
    <div className="allocation-resource-grid">
      <Panel title="Ambulance Assignments" icon={Ambulance} className="allocation-panel">
        <div className="allocation-card-grid">
          {vehicles.map((vehicle) => {
            const planned = vehicle.victim_ids.length
            const status = !vehicle.available ? 'Unavailable' : planned ? 'Planned assignment' : 'No assignment'
            return <article className="allocation-resource-card" key={vehicle.id}>
              <div className="allocation-card-title">
                <h3>{vehicle.id}</h3>
                <span className="allocation-badge" data-tone={vehicle.available ? 'ready' : 'muted'}>
                  {vehicle.available ? 'Available' : 'Unavailable'}
                </span>
              </div>
              <dl className="allocation-resource-facts">
                <div><dt>Carrying capacity</dt><dd>{vehicle.capacity}</dd></div>
                <div><dt>Planned utilization</dt><dd>{planned} / {vehicle.capacity}</dd></div>
                <div><dt>Destination</dt><dd>{vehicle.hospital_id ?? '—'}</dd></div>
                <div><dt>Assignment status</dt><dd>{status}</dd></div>
              </dl>
              <CapacityBar used={planned} capacity={vehicle.capacity} label={`Planned utilization for ${vehicle.id}`} />
              {planned > 0 && <ul className="allocation-tags" aria-label="Assigned victims">
                {assignments.filter((item) => item.ambulance_id === vehicle.id).map((item) =>
                  <li key={item.victim_id}><span data-priority={item.priority}>{item.victim_id} · {item.priority}</span></li>)}
              </ul>}
              <div className="allocation-actions">
                <MapFocus id={vehicle.id} type="vehicle" source={source} />
                {!!planned && <button className="command-button" type="button" aria-label={`Explain ${vehicle.id}`} onClick={() => {
                  setSelected({
                    id: vehicle.id, type: 'vehicle',
                    intro: `${planned} planned for ${vehicle.hospital_id}. All victims in this dispatch wave share that destination.`,
                    entries: assignments.filter((item) => item.ambulance_id === vehicle.id).map((item) => ({ ...item, assigned: true })),
                  })
                  dialog.current.showModal()
                }}>Explain</button>}
              </div>
            </article>
          })}
        </div>
        {!vehicles.length && <p className="allocation-empty">Ambulances appear when the city data is available.</p>}
      </Panel>
      <Panel title="Hospital Capacity" icon={Hospital} className="allocation-panel">
        <div className="allocation-card-grid">
          {hospitals.map((hospital) => <article className="allocation-resource-card" key={hospital.id}>
            <div className="allocation-card-title">
              <h3>{hospital.id}</h3>
              <span className="allocation-badge" data-tone={hospital.status === 'closed' ? 'danger' : hospital.status === 'limited' ? 'caution' : 'ready'}>
                {hospital.status}
              </span>
            </div>
            <dl className="allocation-resource-facts">
              <div><dt>Eligibility</dt><dd>{eligibilityNames[hospital.eligibility] ?? 'Ineligible'}</dd></div>
              <div><dt>Configured capacity</dt><dd>{hospital.configured_capacity}</dd></div>
              <div><dt>Actual effective beds</dt><dd>{hospital.available_capacity}</dd></div>
              <div><dt>Planned arrivals</dt><dd>{hospital.planned_arrivals}</dd></div>
              <div><dt>Projected remaining</dt><dd>{hospital.projected_remaining}</dd></div>
            </dl>
            <CapacityBar used={hospital.planned_arrivals} capacity={hospital.available_capacity} label={`Planned beds at ${hospital.id}`} />
            {hospital.victim_ids.length > 0 && <ul className="allocation-tags" aria-label="Planned arrivals">
              <li>Ambulances {hospital.ambulance_ids.join(', ')}</li>
              <li>Victims {hospital.victim_ids.join(', ')}</li>
            </ul>}
            <div className="allocation-actions"><MapFocus id={hospital.id} type="hospital" source={source} /></div>
          </article>)}
        </div>
        {!hospitals.length && <p className="allocation-empty">Hospital capacity is unavailable.</p>}
      </Panel>
      <ExplanationDialog dialog={dialog} selected={selected} source={source} constraints={constraints} />
    </div>
  )
}

const pageSize = 10
const filterDefaults = { status: '', priority: '', ambulance: '', hospital: '', sort: 'priority' }

export function VictimAssignments({ plan, constraints }) {
  const [filters, setFilters] = useState(filterDefaults)
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState(null)
  const dialog = useRef(null)
  const filtered = victimRows(plan).filter((row) =>
    (!filters.status || filters.status === (row.assigned ? 'assigned' : 'unassigned')) &&
    (!filters.priority || row.priority === filters.priority) &&
    (!filters.ambulance || row.ambulance_id === filters.ambulance) &&
    (!filters.hospital || row.hospital_id === filters.hospital))
  filtered.sort((a, b) => {
    if (filters.sort === 'id') return a.victim_id.localeCompare(b.victim_id)
    const priority = a.priority.localeCompare(b.priority)
    return (filters.sort === 'lowest' ? -priority : priority) || a.victim_id.localeCompare(b.victim_id)
  })
  const controls = [
    ['status', 'Assignment status', [['', 'All statuses'], ['assigned', 'Assigned'], ['unassigned', 'Unassigned']]],
    ['priority', 'Priority', [['', 'All priorities'], ...priorityLevels.map((item) => [item, item])]],
    ['ambulance', 'Ambulance', [['', 'All ambulances'], ...plan.vehicles.map(({ id }) => [id, id])]],
    ['hospital', 'Hospital', [['', 'All hospitals'], ...plan.hospitals.map(({ id }) => [id, id])]],
    ['sort', 'Sort by', [['priority', 'Highest priority'], ['lowest', 'Lowest priority'], ['id', 'Victim ID']]],
  ]
  return (
    <Panel title="Victim Assignments" icon={ListOrdered} className="allocation-panel">
      <div className="allocation-controls">
        {controls.map(([key, label, items]) => <label key={key}>
          <span>{label}</span>
          <select value={filters[key]} onChange={(event) => {
            setFilters({ ...filters, [key]: event.target.value })
            setPage(0)
          }}>
            {items.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>)}
      </div>
      <div className="allocation-table-wrap">
        <table className="allocation-table">
          <thead><tr>{['Victim', 'Severity', 'Priority', 'Ambulance', 'Hospital', 'Status', 'Actions'].map((label) =>
            <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>
            {filtered.slice(page * pageSize, (page + 1) * pageSize).map((row) => <tr key={row.victim_id}>
              <th scope="row">{row.victim_id}</th>
              <td data-label="Severity" className="capitalize">{row.severity}</td>
              <td data-label="Priority"><span className="reason-pill" data-priority={row.priority}>{row.priority}</span></td>
              <td data-label="Ambulance">{row.ambulance_id ?? '—'}</td>
              <td data-label="Hospital">{row.hospital_id ?? '—'}</td>
              <td data-label="Status"><span className="allocation-badge" data-tone={row.assigned ? 'ready' : 'muted'}>
                {row.assigned ? 'Assigned' : 'Unassigned'}
              </span></td>
              <td className="allocation-table-actions">
                <div className="allocation-actions">
                  <button className="command-button" type="button" aria-label={`Explain ${row.victim_id}`} onClick={() => {
                    setSelected({ id: row.victim_id, type: 'victim', entries: [row] })
                    dialog.current.showModal()
                  }}>Explain</button>
                  <MapFocus id={row.victim_id} type="victim" source={plan} />
                </div>
              </td>
            </tr>)}
            {!filtered.length && <tr><td colSpan={7}>No victims match these filters.</td></tr>}
          </tbody>
        </table>
      </div>
      {filtered.length > 0 && <div className="allocation-pagination">
        <span>{page * pageSize + 1}–{Math.min(filtered.length, (page + 1) * pageSize)} of {filtered.length} victims</span>
        <button className="command-button" type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous page</button>
        <button className="command-button" type="button" disabled={(page + 1) * pageSize >= filtered.length}
          onClick={() => setPage(page + 1)}>Next page</button>
      </div>}
      <ExplanationDialog dialog={dialog} selected={selected} source={plan} constraints={constraints} />
    </Panel>
  )
}
