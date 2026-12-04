import { useRef, useState } from 'react'
import { Cross, ListOrdered, MapPinned, Truck, X } from 'lucide-react'
import { Link } from 'react-router'
import Panel from '../command/Panel.jsx'
import { describeFact, eligibilityNames, priorityNames } from './presentation.js'

export function ReasoningOverview({ result, ruleCount }) {
  const metrics = [
    ['Observed facts', result?.observed.length],
    ['Inferred facts', result?.inferred.length],
    ['Knowledge base rules', ruleCount],
    ['Fired rule instances', result?.trace.length],
    ['Inference passes', result?.passes],
    ['Execution time', result && `${result.duration_ms.toFixed(1)} ms`],
  ]
  return (
    <dl className="reason-metrics" aria-label="Reasoning overview">
      {metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}
    </dl>
  )
}

function MapFocusLink({ victim, result, children }) {
  return <Link className="command-button" to="/simulation"
    state={{ focus: { id: victim.id, scenario_id: result.scenario_id, revision: result.revision } }}>{children}</Link>
}

export function VictimQueue({ result }) {
  const [priority, setPriority] = useState('')
  const [sort, setSort] = useState('rank')
  const [selected, setSelected] = useState(null)
  const dialog = useRef(null)
  const queueScroll = useRef(null)
  const queue = result.victims.map((victim, index) => ({ ...victim, rank: index + 1 }))
    .filter((victim) => !priority || victim.priority === priority)
  if (sort === 'id') queue.sort((a, b) => a.id.localeCompare(b.id))
  if (sort === 'low') queue.reverse()
  const proofs = selected ? result.trace.filter((step) =>
    selected.rule_ids.includes(step.rule_id) && Object.values(step.bindings).includes(selected.id)) : []

  return (
    <Panel title="Victim Priority Queue" icon={ListOrdered}>
      <div className="reason-controls">
        <label>Priority <select value={priority} onChange={(event) => {
          setPriority(event.target.value)
          queueScroll.current.scrollTop = 0
        }}>
          <option value="">All priorities</option>
          {Object.entries(priorityNames).map(([level, name]) =>
            <option key={level} value={level}>{level} {name}</option>)}
        </select></label>
        <label>Sort by <select value={sort} onChange={(event) => {
          setSort(event.target.value)
          queueScroll.current.scrollTop = 0
        }}>
          <option value="rank">Highest urgency</option><option value="low">Lowest urgency</option><option value="id">Victim ID</option>
        </select></label>
        <span className="reason-muted">{queue.length} of {result.victims.length} waiting</span>
      </div>
      <div className="reason-table-wrap" ref={queueScroll} tabIndex={0} role="region" aria-label="Ranked victims">
        <table className="reason-table">
          <thead><tr><th>Rank</th><th>Victim</th><th>Severity</th><th>Priority</th><th>Environmental risk</th>
            <th>Accessibility</th><th>Evidence</th></tr></thead>
          <tbody>
            {queue.map((victim) => <tr key={victim.id}>
              <td>{victim.rank}</td>
              <td><Link to="/simulation" state={{ focus: { id: victim.id, scenario_id: result.scenario_id, revision: result.revision } }}
                title="Focus map on this victim">{victim.id}</Link></td>
              <td className="capitalize">{victim.severity}</td>
              <td><span className="reason-pill" data-priority={victim.priority}>{victim.priority} {priorityNames[victim.priority]}</span></td>
              <td>{victim.environmental_danger ? 'Danger present' : 'None inferred'}</td>
              <td title={victim.accessibility_warning ?? undefined}>{victim.accessibility_warning ? 'Isolated' : 'No warning'}</td>
              <td><button type="button" className="command-button" aria-label={`Explain ${victim.id}`} onClick={() => {
                setSelected(victim)
                dialog.current.showModal()
              }}>Explain</button></td>
            </tr>)}
            {!queue.length && <tr><td colSpan={7}>No victims match this priority.</td></tr>}
          </tbody>
        </table>
      </div>
      <dialog ref={dialog} className="reason-dialog" aria-label="Victim AI explanation">
        <header><h2>{selected?.id} · AI Explanation</h2>
          <button type="button" className="icon-button" aria-label="Close explanation" onClick={() => dialog.current.close()}><X size={17} /></button>
        </header>
        {selected && <div className="reason-dialog-content">
          <div className="reason-controls">
            <span className="reason-pill" data-priority={selected.priority}>{selected.priority} {priorityNames[selected.priority]}</span>
            <span className="capitalize">{selected.severity} injuries</span>
            <MapFocusLink victim={selected} result={result}><MapPinned size={16} /> Focus map</MapFocusLink>
          </div>
          <p>{selected.explanation}</p>
          {selected.accessibility_warning && <p>{selected.accessibility_warning}</p>}
          <ol className="reason-proof">
            {proofs.map((step, index) => <li key={index}>
              <strong>{step.rule_id} · {step.rule_name}</strong>
              <span>{step.explanation}</span>
              <code>{describeFact(step.conclusion)}</code>
            </li>)}
          </ol>
        </div>}
      </dialog>
    </Panel>
  )
}

export function ResourceEligibility({ result }) {
  return (
    <div className="reason-resource-grid">
      <Panel title="Hospital Eligibility" icon={Cross}>
        <ul className="reason-resources">
          {result.hospitals.map((item) => <li key={item.id}>
            <div><strong>{item.id}</strong><span className="reason-pill" data-eligibility={item.eligibility}>{eligibilityNames[item.eligibility]}</span></div>
            <p>{item.explanation}</p>
            <p>{item.available_capacity} of {item.configured_capacity} configured beds effective{item.damage && ` · ${item.damage} damage`}</p>
            {item.accessibility_warning && <p>{item.accessibility_warning}</p>}
            <small>Rules {item.rule_ids.join(', ')}</small>
          </li>)}
        </ul>
        <p className="reason-footnote">Operational eligibility does not establish a route to a hospital.</p>
      </Panel>
      <Panel title="Vehicle Dispatch Eligibility" icon={Truck}>
        <ul className="reason-resources">
          {result.vehicles.map((item) => <li key={item.id}>
            <div><strong>{item.id}</strong><span className="reason-pill" data-eligibility={item.dispatch_eligible ? 'eligible' : 'ineligible'}>
              {item.dispatch_eligible ? 'Dispatch candidate' : 'Unavailable'}
            </span></div>
            <p>Capacity {item.capacity} · Rules {item.rule_ids.join(', ')}</p>
            {item.warning && <small>{item.warning}</small>}
          </li>)}
        </ul>
      </Panel>
    </div>
  )
}
