import { useState } from 'react'
import { Route } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import Panel from '../command/Panel.jsx'

const algorithmNames = { bfs: 'BFS', ucs: 'UCS', astar: 'A*' }
const algorithmOptions = { bfs: 'Breadth-First Search (BFS)', ucs: 'Uniform Cost Search (UCS)', astar: 'A* Search' }
const statusMessages = {
  no_accepted_allocation: 'Accept a current rescue allocation to plan routes.',
  ready: 'Ready to generate routes.',
  generated: 'Routes generated and ready for review.',
  accepted: 'Routes accepted for future execution.',
  invalidated: 'Routes invalidated. Use the current accepted allocation to regenerate them.',
  partial: 'Some routes are unavailable. Review the failed legs before replanning.',
  failed: 'No complete routes are available for this allocation.',
}
const pendingMessages = { solve: 'Planning rescue routes…', compare: 'Comparing search algorithms…',
  accept: 'Accepting routes…', clear: 'Clearing routes…' }
const costFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 })
const timeFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3, minimumFractionDigits: 3 })
const formatCost = (cost) => cost == null ? '—' : costFormat.format(cost)
const formatTime = (duration) => `${timeFormat.format(duration)} ms`

function FocusMap({ mission, plan, showRoutes }) {
  return <Link className="command-button" to="/simulation" onClick={showRoutes}
    state={{ focus: { id: mission.ambulance_id, type: 'vehicle', scenario_id: plan.scenario_id, revision: plan.revision },
      isolateRoute: mission.failure ? undefined : mission.ambulance_id }}>Focus Map</Link>
}

export default function RoutePlanning({ routing, showRoutes, executing }) {
  const [algorithm, setAlgorithm] = useState('astar')
  const navigate = useNavigate()
  const { allocationId, busy, canRun, error, plan, status } = routing

  async function compare() {
    if (await routing.compare()) navigate('/ai-analytics', { state: { routeOptimization: true } })
  }

  return <Panel title="Route Planning" icon={Route} className="allocation-panel route-panel">
    <div className="allocation-controls">
      <label><span>Search algorithm</span><select value={algorithm} disabled={Boolean(busy)}
        onChange={(event) => setAlgorithm(event.target.value)}>
        {Object.entries(algorithmOptions).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </select></label>
      <button type="button" className="command-button allocation-primary" disabled={!canRun}
        onClick={async () => { if ((await routing.solve(algorithm))?.plan?.metrics.successful) showRoutes() }}>Generate Routes</button>
      <button type="button" className="command-button" disabled={!canRun} onClick={compare}>Compare Algorithms</button>
      <button type="button" className="command-button" disabled={!canRun || status !== 'generated'}
        onClick={routing.accept}>Accept Routes</button>
      <button type="button" className="command-button" disabled={!canRun || !plan} onClick={routing.clear}>Clear Routes</button>
    </div>
    <p className="allocation-status" role="status">
      <span className="allocation-badge" data-tone={allocationId ? 'ready' : 'muted'}>
        {executing ? 'Active wave' : allocationId ? 'Allocation accepted' : 'No accepted allocation'}
      </span>{' '}{executing ? 'The active wave is following its execution routes.' : pendingMessages[busy] ?? statusMessages[status]}
    </p>
    {error && <p className="allocation-error" role="alert">{error}</p>}
    {plan && Boolean(plan.missions.length) && <div className="allocation-table-wrap">
      <table className="allocation-table">
        <thead><tr>{['Ambulance', 'Pickup order', 'Hospital', 'Route cost', 'Road segments', 'Feasibility', 'Map'].map((value) =>
          <th key={value} scope="col">{value}</th>)}</tr></thead>
        <tbody>{plan.missions.map((mission) => <tr key={mission.ambulance_id}>
          <th scope="row">{mission.ambulance_id}</th>
          <td data-label="Pickup order">{mission.victim_ids.join(' → ')}</td>
          <td data-label="Hospital">{mission.hospital_id}</td>
          <td data-label="Route cost">{formatCost(mission.cost)}</td>
          <td data-label="Road segments">{mission.edge_count}</td>
          <td data-label="Feasibility">{mission.failure || `Feasible · ${algorithmNames[plan.algorithm]}`}</td>
          <td data-label="Map"><FocusMap mission={mission} plan={plan} showRoutes={showRoutes} /></td>
        </tr>)}</tbody>
      </table>
    </div>}
  </Panel>
}

function SearchExplanation({ plan }) {
  const [missionIndex, setMissionIndex] = useState(0)
  const [legIndex, setLegIndex] = useState(0)
  const mission = plan.missions[missionIndex]
  const leg = mission.legs[legIndex]
  return <Panel title="Search Explanation" icon={Route} className="allocation-panel route-panel">
    <details>
      <summary>Inspect a route leg</summary>
      <div className="allocation-controls">
        <label><span>Ambulance</span><select value={missionIndex} onChange={(event) => {
          setMissionIndex(Number(event.target.value))
          setLegIndex(0)
        }}>{plan.missions.map(({ ambulance_id }, index) => <option key={ambulance_id} value={index}>{ambulance_id}</option>)}</select></label>
        <label><span>Route leg</span><select value={legIndex} onChange={(event) => setLegIndex(Number(event.target.value))}>
          {mission.legs.map(({ start, goal }, index) => <option key={index} value={index}>{start.id} → {goal.id}</option>)}
        </select></label>
      </div>
      <dl className="allocation-metrics">
        {[['Start node', leg.start.node_id], ['Goal node', leg.goal.node_id],
          ['Expanded nodes', leg.expanded.length], ['Route cost', formatCost(leg.cost)]].map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <p><strong>Path</strong> · {leg.node_ids.length ? leg.node_ids.join(' → ') : 'Unreachable'}</p>
      <details><summary>Expanded node order</summary><p>{leg.expanded.join(' → ')}</p></details>
      {leg.steps.length > 0 && <div className="allocation-table-wrap">
        <table className="allocation-table">
          <caption>First {leg.steps.length} queue expansions</caption>
          <thead><tr>{['Node', 'g(n)', 'h(n)', 'f(n)'].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{leg.steps.map((step, index) => <tr key={index}>
            <th scope="row">{step.node_id}</th>
            <td data-label="g(n)">{formatCost(step.g)}</td><td data-label="h(n)">{formatCost(step.h)}</td>
            <td data-label="f(n)">{formatCost(step.f)}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      <p className="allocation-note">{{
        astar: 'A* ranks nodes by actual cost plus a lower bound on remaining cost.',
        ucs: 'UCS ranks nodes by accumulated route cost.',
        bfs: 'BFS expands nodes in queue order and minimizes the number of road segments.',
      }[plan.algorithm]}</p>
    </details>
  </Panel>
}

export function RouteAnalytics({ routing }) {
  const { plan, comparison, canRun, busy, error } = routing
  const metrics = plan && [['Algorithm', algorithmNames[plan.algorithm]], ['Ambulance routes', plan.missions.length],
    ['Successful', plan.metrics.successful], ['Unsuccessful', plan.metrics.unsuccessful],
    ['Total route cost', formatCost(plan.metrics.cost)], ['Planning expansions', plan.metrics.expanded],
    ['Planning time', formatTime(plan.metrics.duration_ms)]]
  return <div className="reason-stack">
    <Panel title="Routing Overview" icon={Route} className="allocation-panel route-panel">
      {metrics ? <>
        <dl className="allocation-metrics">{metrics.map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <p className="allocation-note">Planning counts both pickup orders for ambulances assigned two victims.</p>
      </>
        : <p className="allocation-note">Generate a current route plan in <Link to="/rescue-teams">Rescue Teams</Link>.</p>}
    </Panel>
    <Panel title="Algorithm Comparison" className="allocation-panel route-panel">
      <div className="allocation-controls"><button type="button" className="command-button" disabled={!canRun}
        onClick={routing.compare}>Compare Algorithms</button>
      {busy === 'compare' && <span role="status">Comparing search algorithms…</span>}</div>
      {error && <p className="allocation-error" role="alert">{error}</p>}
      {comparison && <>
        <p className="allocation-note">Each algorithm measured one fixed stop order per ambulance on the same open roads.</p>
        <div className="allocation-table-wrap">
          <table className="allocation-table">
            <thead><tr>{['Algorithm', 'Route cost', 'Road segments', 'Fixed-order expansions', 'Search time', 'Successful routes'].map((label) =>
              <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{comparison.runs.map(({ algorithm, metrics }) => <tr key={algorithm}>
              <th scope="row">{algorithmNames[algorithm]}</th><td data-label="Route cost">{formatCost(metrics.cost)}</td>
              <td data-label="Road segments">{metrics.edge_count}</td><td data-label="Fixed-order expansions">{metrics.expanded}</td>
              <td data-label="Search time">{formatTime(metrics.duration_ms)}</td>
              <td data-label="Successful routes">{metrics.successful} / {metrics.successful + metrics.unsuccessful}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
    </Panel>
    {Boolean(plan?.missions.length) && <SearchExplanation key={plan.id} plan={plan} />}
  </div>
}
