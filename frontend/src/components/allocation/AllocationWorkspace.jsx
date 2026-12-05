import { useState } from 'react'
import { ChartNoAxesColumnIncreasing, ListFilter, ShieldCheck, Workflow } from 'lucide-react'
import { Link } from 'react-router'
import Panel from '../command/Panel.jsx'
import AllocationComparison from './AllocationComparison.jsx'
import SearchReplay from './SearchReplay.jsx'
import { formatCandidate, formatDuration, metricLabels, searchNames, solverNames } from './presentation.js'
import { useConstraints } from './useConstraints.js'

const sections = ['CSP Overview', 'Constraint Explorer', 'Domain Explorer', 'Search Trace', 'Solver Comparison']

function ConstraintExplorer({ constraints, error, retry }) {
  return <Panel title="Constraint Explorer" icon={ShieldCheck} className="allocation-panel">
    {error && <div className="allocation-controls" role="alert">
      {error}<button className="command-button" type="button" onClick={retry}>Retry constraints</button>
    </div>}
    {!constraints && !error && <p className="allocation-empty">Loading constraints…</p>}
    {constraints && <ul className="allocation-definition-list">{constraints.map((constraint) =>
      <li key={constraint.id}>
        <div className="allocation-card-title">
          <h3>{constraint.id} · {constraint.name}</h3><span className="allocation-badge">{constraint.kind}</span>
        </div>
        <p>{constraint.description}</p>
        <small>{constraint.example}</small>
      </li>)}</ul>}
  </Panel>
}

function DomainExplorer({ domains }) {
  const [selected, setSelected] = useState(domains[0]?.victim_id ?? '')
  const domain = domains.find((item) => item.victim_id === selected)
  return <Panel title="Domain Explorer" icon={ListFilter} className="allocation-panel">
    {!domain ? <p className="allocation-empty">There are no waiting victims in this plan.</p> : <>
      <div className="allocation-controls">
        <label><span>Victim domain</span><select value={selected} onChange={(event) => setSelected(event.target.value)}>
          {domains.map((item) => <option key={item.victim_id} value={item.victim_id}>{item.victim_id} · {item.priority}</option>)}
        </select></label>
        <p>{domain.initial_size} initial pairs · {domain.filtered_size} after static filtering</p>
      </div>
      <div className="allocation-domain-results">
        <section className="allocation-evidence">
          <h3>Feasible candidates</h3>
          {!!domain.candidates.length && <ul className="allocation-tags">{domain.candidates.map((candidate) =>
            <li key={formatCandidate(candidate)}>{formatCandidate(candidate)}</li>)}</ul>}
          <p>{domain.unassigned_reason ?? 'Unassigned remains available as the fallback.'}</p>
        </section>
        <section className="allocation-evidence">
          <h3>Filtered candidates</h3>
          {domain.rejected.length ? <ul className="allocation-domain-rejections">{domain.rejected.map((candidate) =>
            <li key={formatCandidate(candidate)}>
              <strong>{formatCandidate(candidate)}</strong>
              <ul className="allocation-check-list">{candidate.reasons.map((reason) =>
                <li key={reason.id} data-check="fail">{reason.id} · {reason.message}</li>)}</ul>
            </li>)}</ul> : <p>No candidate pairs were removed.</p>}
        </section>
      </div>
    </>}
  </Panel>
}

function CSPOverview({ plan, count }) {
  const totals = plan?.domains.reduce((sum, domain) => ({
    initial: sum.initial + domain.initial_size, remaining: sum.remaining + domain.filtered_size,
  }), { initial: 0, remaining: 0 })
  const metrics = [
    ['Variables', plan?.domains.length],
    ['Initial candidate pairs', totals?.initial],
    ['Filtered domain sizes', totals?.remaining],
    ['Active constraints', count],
    ['Solver mode', solverNames[plan?.mode]],
    ['Search status', searchNames[plan?.status]],
  ]
  return <Panel title="CSP Overview" icon={Workflow} className="allocation-panel">
    <dl className="allocation-metrics">{metrics.map(([label, value]) =>
      <div key={label}><dt>{label}</dt><dd>{value ?? '—'}</dd></div>)}</dl>
    {plan ? <>
      <p className="allocation-note">Objective (P1, P2, P3, P4) · {plan.objective.join(' / ')} · {formatDuration(plan.duration_ms ?? plan.metrics.duration_ms)}</p>
      <dl className="allocation-stats">{Object.entries(metricLabels).map(([key, label]) =>
        <div key={key}><dt>{label}</dt><dd>{plan.metrics[key]}</dd></div>)}</dl>
    </> : <p className="allocation-note">Generate a plan in <Link to="/rescue-teams">Rescue Teams</Link> to inspect its domains and search trace.</p>}
  </Panel>
}

export default function AllocationWorkspace({ allocation, initialSection }) {
  const [tab, setTab] = useState(sections.includes(initialSection) ? initialSection : sections[0])
  const { constraints, error, retry } = useConstraints()
  const plan = allocation.state?.plan

  return <div className="allocation-workspace">
    <nav className="allocation-tabs" aria-label="CSP sections">
      {sections.map((section) => <button type="button" className="command-button" key={section}
        aria-pressed={tab === section} onClick={() => setTab(section)}>{section}</button>)}
    </nav>
    {tab === 'CSP Overview' && <CSPOverview plan={plan} count={constraints?.length} />}
    {tab === 'Constraint Explorer' && <ConstraintExplorer constraints={constraints} error={error} retry={retry} />}
    {tab === 'Domain Explorer' && plan && <DomainExplorer key={plan.id} domains={plan.domains} />}
    {tab === 'Search Trace' && plan && <SearchReplay key={plan.id} plan={plan} />}
    {!plan && ['Domain Explorer', 'Search Trace'].includes(tab) &&
      <Panel title={tab}><p className="allocation-empty">A current plan is required. <Link to="/rescue-teams">Open Rescue Teams</Link></p></Panel>}
    {tab === 'Solver Comparison' && <>
      <div className="allocation-actions">
        <button type="button" className="command-button allocation-primary" disabled={!allocation.canRun || Boolean(allocation.busy)}
          onClick={() => allocation.compare()}><ChartNoAxesColumnIncreasing size={16} aria-hidden="true" /> Compare Solvers</button>
        {allocation.busy && <span role="status">Working…</span>}
      </div>
      {allocation.error && <p className="allocation-error" role="alert">{allocation.error}</p>}
      <AllocationComparison comparison={allocation.comparison} />
    </>}
  </div>
}
