import { Activity, Clock3, Flag, Layers3, Target, UsersRound } from 'lucide-react'
import { statistics } from '../../content/commandCenter.js'
import Panel from './Panel.jsx'
import { waveNames } from '../execution/presentation.js'

export function PageHeader({ title, children }) {
  return (
    <header className="page-heading">
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  )
}

export function StatisticsStrip({ city, scenario, compact = false }) {
  const compactTones = scenario ? ['critical', 'amber', 'vehicle'] : ['critical', 'cyan', 'vehicle']
  const items = compact ? statistics.filter(({ tone }) => compactTones.includes(tone)) : statistics
  const capacity = city?.hospitals.reduce(({ available, total }, site) => ({
    available: available + site.available_capacity,
    total: total + site.total_capacity,
  }), { available: 0, total: 0 })
  const values = {
    blue: scenario?.victims.length,
    critical: scenario?.victims.filter((victim) => victim.severity === 'critical').length,
    positive: scenario?.victims.filter((victim) => victim.status === 'rescued').length,
    vehicle: scenario?.available_vehicle_ids.length ?? city?.rescue_vehicles.filter((vehicle) => vehicle.status === 'standby').length,
    amber: scenario?.blocked_road_ids.length ?? city?.graph.roads.filter((road) => road.blocked).length,
    violet: capacity && `${scenario?.hospitals.reduce((sum, site) => sum + site.available_capacity, 0) ?? capacity.available} / ${capacity.total}`,
  }

  return (
    <dl className={`statistics-strip ${compact ? 'compact-stats' : ''}`} aria-label="Simulation statistics">
      {items.map(({ label, value, icon: Icon, tone }) => (
        <div className="stat-card" data-tone={tone} key={label}>
          <span className="stat-icon"><Icon size={24} strokeWidth={1.7} aria-hidden="true" /></span>
          <div><dt>{label}</dt><dd>{values[tone] ?? value ?? '—'}</dd></div>
        </div>
      ))}
    </dl>
  )
}

const missionFields = [
  { label: 'Current disaster', value: 'None', icon: Activity },
  { label: 'Mission status', value: 'Standby', icon: Flag },
  { label: 'Elapsed time', value: '00:00', icon: Clock3 },
  { label: 'Selected algorithm', value: 'Not configured', icon: Layers3 },
]

export function MissionStatus({ scenario, execution }) {
  const progress = execution?.total ? Math.round(execution.rescued * 100 / execution.total) : 0
  const fields = scenario ? [
    { label: 'Current disaster', value: scenario.disaster, icon: Activity },
    { label: 'Mission status', value: 'Disaster Active — Awaiting Rescue Planning', icon: Flag },
    { label: 'Intensity', value: scenario.intensity, icon: Layers3 },
    { label: 'Affected buildings', value: scenario.affected_buildings.length, icon: Layers3 },
    { label: 'Waiting victims', value: scenario.victims.filter((victim) => victim.status === 'waiting').length, icon: UsersRound },
    { label: 'Road network', icon: Activity, value: scenario.operational_graph.components.length === 1
      ? 'Connected' : `${scenario.operational_graph.components.length} separate regions` },
  ] : missionFields
  if (scenario && execution?.wave) fields.splice(1, 5,
    { label: 'Mission status', value: waveNames[execution.status], icon: Flag },
    { label: 'Total victims', value: execution.total, icon: UsersRound },
    { label: 'Waiting victims', value: execution.waiting, icon: UsersRound },
    { label: 'Victims onboard', value: execution.onboard, icon: UsersRound },
    { label: 'Victims rescued', value: execution.rescued, icon: UsersRound },
    { label: 'Active ambulances', value: execution.active, icon: Activity },
    { label: 'Completed this wave', value: execution.completed, icon: Activity },
    { label: 'Completed across waves', value: execution.cumulative_completed, icon: Activity },
    { label: 'Blocked agents', value: execution.blocked, icon: Flag },
    { label: 'Beds available', value: scenario.hospitals.reduce((total, site) => total + site.available_capacity, 0), icon: Layers3 },
  )
  return (
    <Panel title="Mission Status" icon={Target} collapsible>
      <dl className="mission-list">
        {fields.map(({ label, value, icon: Icon }) => (
          <div key={label}>
            <dt><Icon size={15} aria-hidden="true" />{label}</dt>
            <dd className={label === 'Mission status' ? 'mission-state-active' : 'capitalize'}>{value}</dd>
          </div>
        ))}
        <div className="mission-progress">
          <dt><Target size={15} aria-hidden="true" />Rescue progress</dt>
          <dd>{progress}%</dd>
          <progress aria-label="Rescue progress" value={progress} max={100} />
        </div>
      </dl>
    </Panel>
  )
}

export function EmptyState({ icon: Icon, title, children }) {
  return (
    <div className="empty-state">
      <Icon size={26} aria-hidden="true" />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  )
}
