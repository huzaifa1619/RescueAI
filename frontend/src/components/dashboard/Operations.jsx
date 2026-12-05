import {
  Activity, Ambulance, Bed, CircleCheck, Clock3, Flag, MapPinned, Target, TrafficCone, TriangleAlert, UsersRound,
} from 'lucide-react'
import { Link } from 'react-router'
import Panel from '../command/Panel.jsx'
import { agentNames, waveNames } from '../execution/presentation.js'
import { priorityNames } from '../reasoning/presentation.js'

const percentage = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 })
const decimal = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 })
const statusColors = ['#77cafa', '#fac477', '#64e2a3']

export function LinkButton({ to, state, children }) {
  return <Link className="command-button dashboard-link" to={to} state={state}>{children}</Link>
}

export function Stats({ entries, className = '' }) {
  return <dl className={`dashboard-stats ${className}`}>
    {entries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>
}

export function Empty({ children }) {
  return <p className="dashboard-note">{children}</p>
}

export function ExecutiveSummary({ incident, rescue, fleet, beds_remaining: beds }) {
  const metrics = [
    ['Total victims', rescue.total, UsersRound, 'cyan'],
    ['Waiting victims', rescue.waiting, Clock3, rescue.waiting ? 'amber' : 'cyan'],
    ['Victims onboard', rescue.onboard, Ambulance, 'cyan'],
    ['Rescued victims', rescue.rescued, CircleCheck, 'green'],
    ['Rescue success', `${percentage.format(rescue.success_percent)}%`, Target, 'green'],
    ['Active ambulances', fleet.active, Activity, 'cyan'],
    ['Available beds', beds, Bed, beds ? 'cyan' : 'red'],
    ['Blocked roads', incident?.blocked_roads ?? 0, TrafficCone, incident?.blocked_roads ? 'red' : 'cyan'],
  ]
  return <dl className="dashboard-kpis" aria-label="Executive summary">
    {metrics.map(([label, value, Icon, tone]) => <div key={label} data-tone={tone}>
      <dt><Icon size={17} aria-hidden="true" />{label}</dt><dd>{value}</dd>
    </div>)}
  </dl>
}

function AdmissionTimeline({ points }) {
  if (!points.length) return <Empty>Admissions will appear after rescue execution starts.</Empty>
  const elapsed = points.at(-1).simulation_seconds
  const last = points.at(-1).admitted
  if (!last) return <Empty>No admissions recorded yet.</Empty>

  const plot = { left: 30, right: 289, bottom: 73, top: 12 }
  const x = (value) => plot.left + (value / (elapsed || 1)) * (plot.right - plot.left)
  const y = (value) => plot.bottom - (value / last) * (plot.bottom - plot.top)
  const path = points.flatMap(({ simulation_seconds: time, admitted }, index) => index
    ? [`H ${x(time)}`, `V ${y(admitted)}`]
    : [`M ${x(time)} ${y(admitted)}`]).join(' ')
  return <figure className="dashboard-timeline">
    <figcaption>Admissions over simulation time</figcaption>
    <svg viewBox="0 0 310 99" role="img" aria-label={`${last} cumulative admissions by ${decimal.format(elapsed)} simulated seconds`}>
      <path d={`M ${plot.left} ${plot.top} V ${plot.bottom} H ${plot.right}`} className="timeline-axis" />
      <path d={path} className="timeline-path" />
      {points.map(({ simulation_seconds: time, admitted }) =>
        <circle cx={x(time)} cy={y(admitted)} r="2.5" key={time}><title>{decimal.format(time)} s · {admitted} admitted</title></circle>)}
      <text x="20" y={plot.top + 3} textAnchor="end">{last}</text>
      <text x="20" y={plot.bottom + 3} textAnchor="end">0</text>
      <text x={plot.left} y="91">0 s</text>
      <text x={plot.right} y="91" textAnchor="end">{decimal.format(elapsed)} s</text>
    </svg>
  </figure>
}

export function RescueProgress({ rescue, timeline }) {
  const counts = [rescue.waiting, rescue.onboard, rescue.rescued]
  const stops = [
    0, counts[0] / (rescue.total || 1) * 100, (counts[0] + counts[1]) / (rescue.total || 1) * 100, 100,
  ]
  const background = rescue.total ? `conic-gradient(${statusColors.map((color, index) =>
    `${color} ${stops[index]}% ${stops[index + 1]}%`).join(', ')})` : undefined
  return <Panel title="Rescue Progress" icon={Target} className="dashboard-panel dashboard-progress">
    <div className="dashboard-distribution">
      <div className="dashboard-donut" style={{ background }} aria-hidden="true">
        <div><strong>{percentage.format(rescue.success_percent)}%</strong><span>admitted</span></div>
      </div>
      <ul className="dashboard-chart-key" aria-label="Victim status distribution">
        {['Waiting', 'Onboard', 'Rescued'].map((label, index) => <li key={label}>
          <i style={{ background: statusColors[index] }} /><span>{label}</span><strong>{counts[index]}</strong>
        </li>)}
      </ul>
    </div>
    <Stats entries={[
      ['Waves completed', rescue.completed_waves], ['Active missions', rescue.active],
      ['Missions completed', rescue.cumulative_completed], ['Blocked missions', rescue.blocked],
    ]} />
    <AdmissionTimeline points={timeline} />
  </Panel>
}

export function Situation({ incident, rescue, hospitals, routing }) {
  const ready = routing?.freshness === 'current' && routing.phase === 'accepted'
  const execution = rescue.total > 0 && rescue.total === rescue.rescued
    ? 'Completed' : ready ? 'Ready for dispatch' : rescue.wave ? waveNames[rescue.status] : incident ? 'Awaiting dispatch' : 'Standby'
  return <Panel title="Disaster Situation" icon={MapPinned} className="dashboard-panel">
    <dl className="dashboard-rows">
      {[['Disaster', incident?.disaster ?? 'None'], ['Intensity', incident?.intensity ?? '—'],
        ['Scenario status', incident ? 'Active incident' : 'Standby'],
        ['Affected buildings', incident?.affected_buildings ?? 0], ['Blocked roads', incident?.blocked_roads ?? 0],
        ['Isolated areas', incident?.isolated_areas ?? 0],
        ['Operational hospitals', incident?.operational_hospitals ?? hospitals.filter((site) => site.status === 'operational').length],
        ['Damaged hospitals', incident?.damaged_hospitals ?? 0], ['Rescue wave', rescue.wave || '—'],
        ['Execution', execution]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    {rescue.message && <Empty>{rescue.message}</Empty>}
    <LinkButton to="/disaster-control">Disaster Control</LinkButton>
  </Panel>
}

export function Priorities({ counts, status, waiting, executionStatus }) {
  const executing = ['running', 'paused', 'blocked'].includes(executionStatus)
  const labels = {
    no_scenario: 'Generate a disaster to assess victim priorities.',
    required: 'Run inference to classify waiting victims.',
    outdated: executing ? 'Rescue activity changed this revision. Run inference to refresh priorities for victims still waiting.'
      : 'The scenario changed. Run inference for current priorities.',
    incomplete: 'Inference did not reach a fixed point. Final priorities are unavailable.',
  }
  const noneWaiting = status !== 'no_scenario' && waiting === 0
  return <Panel title="Waiting Victim Priorities" icon={TriangleAlert} className="dashboard-panel">
    {noneWaiting ? <Empty>No waiting victims.</Empty> : counts ? <ul className="dashboard-bars priority-bars">
      {Object.entries(priorityNames).map(([key, name]) => <li key={key} data-priority={key}>
        <span>{key} · {name}</span><strong>{counts[key]}</strong>
        <meter min={0} max={waiting || 1} value={counts[key]} aria-label={`${key} ${name}`} />
      </li>)}
    </ul> : <Empty>{labels[status]}</Empty>}
    <LinkButton to="/ai-analytics">Review AI priorities</LinkButton>
  </Panel>
}

export function Fleet({ fleet }) {
  return <Panel title="Ambulance Utilization" icon={Ambulance} className="dashboard-panel"
    action={<LinkButton to="/rescue-teams">Rescue Teams</LinkButton>}>
    <Stats entries={[
      ['Fleet total', fleet.total], ['Available', fleet.available], ['Active', fleet.active], ['Blocked', fleet.blocked],
    ]} />
    <div className="fleet-occupancy"><label htmlFor="fleet-seats">Actual seat occupancy <strong>{fleet.occupied} / {fleet.capacity}</strong></label>
      <meter id="fleet-seats" min={0} max={fleet.capacity || 1} value={fleet.occupied} /></div>
    <div className="dashboard-table-wrap"><table className="dashboard-table">
      <thead><tr>{['ID', 'State', 'Onboard', 'Destination', 'Stops'].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{fleet.vehicles.map((vehicle) => <tr key={vehicle.id}>
        <th scope="row">{vehicle.id}</th>
        <td>{vehicle.state === 'standby' && !vehicle.available ? 'Unavailable' : agentNames[vehicle.state]}</td>
        <td>{vehicle.onboard}/{vehicle.capacity}</td><td>{vehicle.destination ?? '—'}</td>
        <td>{vehicle.stops_total ? `${vehicle.stops_done}/${vehicle.stops_total}` : '—'}</td>
      </tr>)}</tbody>
    </table></div>
  </Panel>
}

export function Hospitals({ hospitals, remaining }) {
  return <Panel title="Hospital Capacity" icon={Bed} className="dashboard-panel"
    action={<span className="dashboard-header-value">{remaining} remaining beds</span>}>
    <ul className="hospital-list">
      {hospitals.map((site) => <li key={site.id}>
        <div className="hospital-name"><h3>{site.id} · {site.name}</h3><span data-hospital-status={site.status}>{site.status}</span></div>
        <div className="capacity-bar" role="img"
          aria-label={`${site.remaining} remaining, ${site.admitted} admitted, ${site.unavailable} unavailable of ${site.configured} configured`}>
          {['remaining', 'admitted', 'unavailable'].map((key) => <span key={key} data-capacity={key} style={{ flex: site[key] }} />)}
        </div>
        <Stats className="hospital-stats" entries={[
          ['Configured', site.configured], ['Effective', site.effective], ['Admitted', site.admitted],
          ['Remaining', site.remaining], ['Unavailable', site.unavailable],
        ]} />
      </li>)}
    </ul>
    <ul className="capacity-key" aria-label="Capacity bar legend">
      <li data-capacity="remaining">Remaining</li><li data-capacity="admitted">Actual admissions</li>
      <li data-capacity="unavailable">Unavailable after damage</li>
    </ul>
  </Panel>
}

export function WaveHistory({ waves }) {
  return <Panel title="Rescue Wave History" icon={Flag} className="dashboard-panel dashboard-history">
    {waves.length ? <div className="dashboard-table-wrap"><table className="dashboard-table">
      <thead><tr>{['Wave', 'Dispatched', 'Assigned', 'Admitted', 'Missions completed', 'Blocked during wave', 'Sim. time'].map((label) =>
        <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{waves.map((wave) => <tr key={wave.number}>
        <th scope="row">{wave.number}</th><td>{wave.dispatched}</td><td>{wave.assigned}</td><td>{wave.admitted}</td>
        <td>{wave.completed}</td><td>{wave.blocked}</td><td>{percentage.format(wave.duration_seconds)} s</td>
      </tr>)}</tbody>
    </table></div> : <Empty>Completed waves will appear here.</Empty>}
  </Panel>
}
