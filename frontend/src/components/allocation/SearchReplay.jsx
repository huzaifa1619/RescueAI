import { useState } from 'react'
import { ListTree, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react'
import Panel from '../command/Panel.jsx'
import { formatCandidate, solverNames } from './presentation.js'

const eventNames = {
  select: 'Variable selected', attempt: 'Candidate attempted', accept: 'Assignment accepted',
  reject: 'Candidate rejected', backtrack: 'Backtrack', best: 'Best plan updated',
  prune: 'Branch pruned', limit: 'Search limit',
}

function CountList({ title, values, empty = 'None recorded' }) {
  const entries = Object.entries(values)
  return (
    <section className="allocation-evidence">
      <h4>{title}</h4>
      {entries.length ? <dl className="allocation-counts">{entries.map(([id, count]) =>
        <div key={id}><dt>{id}</dt><dd>{count}</dd></div>)}</dl> : <p>{empty}</p>}
    </section>
  )
}

export default function SearchReplay({ plan }) {
  const [cursor, setCursor] = useState(0)
  const trace = plan.trace
  const event = trace[cursor]
  if (!event) return <p className="allocation-empty">This search did not retain detailed steps.</p>
  return (
    <Panel title="Search Trace Replay" icon={ListTree} className="allocation-panel">
      <p className="allocation-note" role="status">
        Recorded step {cursor + 1} of {trace.length}.
        {plan.trace_truncated && ' The trace was truncated. Search totals include steps that were not retained.'}
      </p>
      <div className="allocation-controls">
        <button type="button" className="command-button" disabled={cursor === 0} onClick={() => setCursor(cursor - 1)}>
          <SkipBack size={16} aria-hidden="true" /> Previous Step
        </button>
        <button type="button" className="command-button" disabled={cursor + 1 >= trace.length} onClick={() => setCursor(cursor + 1)}>
          <SkipForward size={16} aria-hidden="true" /> Next Step
        </button>
        <button type="button" className="command-button" disabled={cursor + 1 >= trace.length} onClick={() => setCursor(trace.length - 1)}>
          <Play size={16} aria-hidden="true" /> Run All
        </button>
        <button type="button" className="command-button" disabled={cursor === 0} onClick={() => setCursor(0)}>
          <RotateCcw size={16} aria-hidden="true" /> Restart
        </button>
        <label><span>Jump to event</span><select value={cursor} onChange={(input) => setCursor(Number(input.target.value))}>
          {trace.map((item, index) => <option key={item.step} value={index}>
            Step {item.step} · {eventNames[item.action] ?? item.action}
          </option>)}
        </select></label>
      </div>
      <div className="allocation-replay" aria-live="polite">
        <div className="allocation-replay-intro">
          <span className="allocation-badge" data-tone={event.action === 'reject' ? 'danger' : event.action === 'backtrack' ? 'caution' : 'ready'}>
            Depth {event.depth}
          </span>
          <h3 className="allocation-replay-heading">{eventNames[event.action] ?? event.action}
            {event.victim_id && ` · ${event.victim_id}`}</h3>
          <p>{event.message}</p>
          <p className="allocation-subtle">{solverNames[event.heuristic]} · Step {event.step}</p>
        </div>
        <div className="allocation-evidence-grid">
          <section className="allocation-evidence">
            <h4>Current domain</h4>
            {event.domain.length ? <ul className="allocation-tags">{event.domain.map((candidate) =>
              <li key={formatCandidate(candidate)}>{formatCandidate(candidate)}</li>)}</ul> : <p>No real candidates recorded for this step.</p>}
            {event.action === 'select' && <p className="allocation-subtle">Unassigned is the fallback.</p>}
          </section>
          <section className="allocation-evidence">
            <h4>Constraint evaluation</h4>
            {event.candidate && <p>{formatCandidate(event.candidate)}</p>}
            {event.checks.length ? <ul className="allocation-check-list">{event.checks.map((check) =>
              <li key={check.id} data-check={check.ok ? 'pass' : 'fail'}>{check.id} · {check.ok ? 'Pass' : 'Fail'} · {check.message}</li>)}</ul>
              : <p>No constraint checks recorded for this step.</p>}
          </section>
          <CountList title="Current domain sizes" values={event.domain_sizes} />
          <CountList title="Degree tie-breaking" values={event.degrees} />
          <CountList title="Remaining ambulance capacity" values={event.remaining_ambulances} />
          <CountList title="Remaining hospital beds" values={event.remaining_hospitals} />
        </div>
        <section className="allocation-evidence">
          <h4>Provisional assignments</h4>
          {event.provisional.length ? <ul className="allocation-tags">{event.provisional.map((item) =>
            <li key={item.victim_id}>{item.victim_id} · {formatCandidate(item)}</li>)}</ul> : <p>None at this step.</p>}
          {event.objective && <p className="allocation-subtle">Provisional objective (P1–P4) · {event.objective.join(' / ')}</p>}
        </section>
      </div>
    </Panel>
  )
}
