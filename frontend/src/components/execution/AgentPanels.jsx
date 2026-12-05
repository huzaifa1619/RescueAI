import { useState } from 'react'
import { Ambulance } from 'lucide-react'
import { Link } from 'react-router'
import Panel from '../command/Panel.jsx'
import { agentNames, canStartExecution, waveNames } from './presentation.js'

function AgentFocus({ agent, state }) {
  return <Link className="command-button" to="/simulation" state={{
    focus: { id: agent.id, type: 'vehicle', scenario_id: state.scenario_id, live: true },
  }}>Focus Map</Link>
}

export function AgentSummary({ state }) {
  const agents = state?.agents.filter((agent) => agent.stops_total)
  return <Panel title="Rescue Teams" icon={Ambulance} collapsible>
    {agents?.length ? <ul className="execution-summary">
      {agents.map((agent) => <li key={agent.id}>
        <strong>{agent.id} · {agentNames[agent.state]}</strong>
        <span>Target {agent.target?.id ?? '—'} · {agent.onboard.length} onboard · {agent.hospital_id}</span>
        <span>{agent.stops_done}/{agent.stops_total} stops <AgentFocus agent={agent} state={state} /></span>
      </li>)}
    </ul> : <p className="panel-note">No rescue teams dispatched.</p>}
  </Panel>
}

export function ExecutionPanel({ execution, route, hospitals }) {
  const { state, busy, locked, error } = execution
  const routeReady = canStartExecution(state, route)
  const active = state?.status === 'running'
  const status = state?.wave ? `Wave ${state.wave} · ${waveNames[state.status]}` :
    routeReady ? 'Accepted routes ready to execute.' : 'Accept a route plan to begin execution.'
  const assigned = state?.agents.filter((agent) => agent.stops_total) ?? []
  return <Panel title="Rescue Execution" icon={Ambulance} className="allocation-panel execution-panel">
    <div className="allocation-controls">
      <button type="button" className="command-button allocation-primary" disabled={Boolean(busy) || active || (!locked && !routeReady)}
        onClick={() => execution.play(route)}>{locked ? 'Resume Execution' : 'Start Execution'}</button>
      <button type="button" className="command-button" disabled={Boolean(busy) || !active} onClick={execution.pause}>Pause Execution</button>
      <button type="button" className="command-button" disabled={Boolean(busy) ||
        !['completed', 'exhausted'].includes(state?.status) || !state.waiting}
        onClick={execution.nextWave}>Generate Next Rescue Wave</button>
    </div>
    <p role="status" className="allocation-status">{status}{state?.message && ` · ${state.message}`}</p>
    {locked && <p className="allocation-note">The active wave owns its missions. Planning resumes after completion or execution reset.</p>}
    {error && <p className="allocation-error" role="alert">{error}</p>}
    {state && <dl className="allocation-metrics">
      {[['Waiting', state.waiting], ['Onboard', state.onboard], ['Rescued', state.rescued], ['Active missions', state.active],
        ['Completed this wave', state.completed], ['Completed across waves', state.cumulative_completed],
        ['Blocked agents', state.blocked]].map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>}
    {assigned.length > 0 && <div className="allocation-table-wrap">
      <table className="allocation-table">
        <thead><tr>{['Ambulance', 'State', 'Current target', 'Onboard', 'Hospital', 'Stops completed', 'Map'].map((heading) =>
          <th key={heading} scope="col">{heading}</th>)}</tr></thead>
        <tbody>{assigned.map((agent) => <tr key={agent.id}>
          <th scope="row">{agent.id}</th><td>{agentNames[agent.state]}</td><td>{agent.target?.id ?? '—'}</td>
          <td>{agent.onboard.length} / {agent.capacity}</td><td>{agent.hospital_id}</td>
          <td>{agent.stops_done}/{agent.stops_total}</td><td><AgentFocus agent={agent} state={state} /></td>
        </tr>)}</tbody>
      </table>
    </div>}
    {state?.wave > 0 && <dl className="execution-admissions" aria-label="Actual hospital admissions">
      {hospitals.map((site) => <div key={site.hospital_id}><dt>{site.hospital_id}</dt>
        <dd>{state.admissions[site.hospital_id] ?? 0} admitted · {site.available_capacity} beds available</dd></div>)}
    </dl>}
  </Panel>
}

export function AgentAnalytics({ execution }) {
  const [selected, setSelected] = useState('')
  const agents = execution?.agents ?? []
  const agent = agents.find((item) => item.id === selected) ?? agents.find((item) => item.stops_total) ?? agents[0]
  const decision = agent?.transitions.at(-1)
  return <Panel title="Intelligent Agents" icon={Ambulance} className="allocation-panel execution-panel">
    <p className="allocation-note">Goal-based ambulance agents use a finite-state machine to deliver assigned victims safely.</p>
    {!agent ? <p className="allocation-note">No agent state is available.</p> : <>
      <div className="allocation-controls"><label>Ambulance <select value={agent.id} onChange={(event) => setSelected(event.target.value)}>
        {agents.map(({ id }) => <option key={id}>{id}</option>)}
      </select></label></div>
      <dl className="allocation-metrics">
        {[['State', agentNames[agent.state]], ['Current access node', agent.node_id],
          ['Target', agent.target?.id ?? '—'], ['Road', agent.road_id ? `${agent.road_id} · ${agent.road_open ? 'Open' : 'Closed'}` : '—'],
          ['Seats free', agent.capacity - agent.onboard.length], ['Destination hospital', agent.hospital_id ?? '—'],
          ['Stops completed', `${agent.stops_done}/${agent.stops_total}`]].map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <div className="allocation-evidence"><h3>Last selected action</h3>
        <p><strong>{decision?.action ?? 'Wait for assignment'}</strong> · {decision?.reason ?? 'No active mission is assigned to this ambulance.'}</p>
      </div>
      {agent.transitions.length > 0 && <ol className="execution-transitions" aria-label="Recent state transitions">
        {agent.transitions.slice().reverse().map((item, index) => <li key={index}>
          <strong>{agentNames[item.state]} · {item.action}</strong><span>{item.reason}</span>
        </li>)}
      </ol>}
    </>}
  </Panel>
}
