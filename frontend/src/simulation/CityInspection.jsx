import { X } from 'lucide-react'
import { eligibilityNames, priorityNames } from '../components/reasoning/presentation.js'
import { agentNames } from '../components/execution/presentation.js'

const labels = {
  building: 'Building', hospital: 'Hospital', station: 'Rescue station',
  vehicle: 'Rescue vehicle', road: 'Road', node: 'Intersection', victim: 'Victim',
}

function entityFields(type, item) {
  switch (type) {
    case 'hospital': return [
      ['Available beds', `${item.available_capacity} / ${item.total_capacity}`],
      ['Status', item.status === 'closed' ? 'Closed' : item.status === 'limited' ? 'Limited' : 'Operational'],
      ['Accepts rescues', item.accepts_rescues ? 'Yes' : 'No'],
      ['Road access', item.road_node],
    ]
    case 'station': return [['Road access', item.road_node]]
    case 'vehicle': return [
      ['Status', item.status], ['Station', item.station_id], ['Road access', item.road_node],
      ['Carrying capacity', item.capacity],
    ]
    case 'road': return [
      ['Intersections', `${item.source} ↔ ${item.destination}`], ['Distance', `${item.length} m`],
      ['Road width', `${item.width} m`], ['Travel cost', `${item.travel_cost} s`],
      ['Accessibility', item.blocked ? 'Blocked' : 'Open'],
    ]
    case 'node': return [['Connections', item.roads.join(', ')]]
    case 'victim': return [
      ['Severity', item.severity], ['Status', 'Waiting for Rescue'],
      ['Location', `${item.location.x.toFixed(1)}, ${item.location.y.toFixed(1)} m`],
      ['Road access', item.road_node], ['Area', item.zone_id ?? item.building_id ?? 'Roadside'],
    ]
    default: return [['Type', item.kind], ['Height', `${item.height} m`], ['Road access', item.road_node]]
  }
}

function inspectionFields(type, item) {
  const fields = entityFields(type, item)
  return item.impact ? [...fields, ['Disaster impact', item.impact]] : fields
}

export function CityHover({ entity }) {
  const { type, value } = entity
  const [, detail] = inspectionFields(type, value)[0]
  const status = type === 'hospital' ? `${inspectionFields(type, value)[1][1]} · ${detail} beds available` : detail
  return (
    <div className="city-hover">
      <strong>{value.id} · {value.name ?? labels[type]}</strong>
      <span>{status}</span>
    </div>
  )
}

function PlannedAllocation({ type, id, plan }) {
  if (!plan) return null
  let details
  if (type === 'victim') {
    const assignment = plan.assignments.find(({ victim_id }) => victim_id === id)
    const unassigned = plan.unassigned.find(({ victim_id }) => victim_id === id)
    if (assignment) details = <p>{assignment.priority} · {assignment.ambulance_id} to {assignment.hospital_id}</p>
    else if (unassigned) details = <p>Unassigned · {unassigned.reason}</p>
  } else if (type === 'vehicle') {
    const vehicle = plan.vehicles.find((item) => item.id === id)
    if (vehicle) details = vehicle.hospital_id ? <>
      <p>{vehicle.victim_ids.length} of {vehicle.capacity} seats planned · {vehicle.hospital_id}</p>
      <p>{vehicle.victim_ids.join(', ')}</p>
    </> : <p>{vehicle.available ? 'Available · No assignment' : 'Unavailable'}</p>
  } else if (type === 'hospital') {
    const hospital = plan.hospitals.find((item) => item.id === id)
    if (hospital) details = <>
      <p>{hospital.planned_arrivals} planned arrivals · {hospital.projected_remaining} projected beds</p>
      {hospital.ambulance_ids.length > 0 && <p>{hospital.ambulance_ids.join(', ')}</p>}
    </>
  }
  if (!details) return null
  return <div className="city-ai-explanation city-allocation-details">
    <strong>{plan.accepted_at ? 'Accepted allocation' : 'Proposed allocation'}</strong>
    {details}
  </div>
}

export default function CityInspection({ selection, onClear, onRemove, busy, reasoning, plan, agent }) {
  const { type, value } = selection
  const showPlan = plan && ['victim', 'vehicle', 'hospital'].includes(type)
  const shown = agent ? { ...value, status: agent.stops_total ? agentNames[agent.state] : value.status, road_node: agent.node_id } : value
  return (
    <aside className="city-inspection" data-reasoning={Boolean(reasoning || showPlan)} aria-label="Selected entity">
      <div className="city-inspection-heading">
        <span>{labels[type]} · {value.id}</span>
        <button type="button" className="icon-button" aria-label="Clear selection" onClick={onClear}>
          <X size={15} aria-hidden="true" />
        </button>
      </div>
      {value.name && <strong>{value.name}</strong>}
      <dl>
        {inspectionFields(type, shown).map(([label, detail]) => (
          <div key={label}><dt>{label}</dt><dd>{detail}</dd></div>
        ))}
      </dl>
      {reasoning && <div className="city-ai-explanation">
        <strong data-priority={reasoning.priority}>{reasoning.priority
          ? `AI Priority · ${reasoning.priority} ${priorityNames[reasoning.priority]}`
          : `AI Eligibility · ${eligibilityNames[reasoning.eligibility]}`}</strong>
        {reasoning.priority && <p>Environmental danger · {reasoning.environmental_danger ? 'Present' : 'None inferred'}</p>}
        <p>{reasoning.explanation}</p>
        {reasoning.accessibility_warning && <p>{reasoning.accessibility_warning}</p>}
        <p>Rules · {reasoning.rule_ids.join(', ')}</p>
      </div>}
      {showPlan && <PlannedAllocation type={type} id={value.id} plan={plan} />}
      {agent?.stops_total > 0 && <div className="city-ai-explanation">
        <strong>Rescue execution</strong>
        <p>{agent.onboard.length} / {agent.capacity} onboard{agent.onboard.length > 0 && ` · ${agent.onboard.join(', ')}`}</p>
        <p>Destination {agent.hospital_id} · Target {agent.target?.id ?? '—'}</p>
        <p>{agent.stops_done}/{agent.stops_total} stops · {agent.remaining_road_ids.length} segments remaining</p>
      </div>}
      {type === 'victim' && onRemove && (
        <button className="command-button remove-victim" type="button" disabled={busy}
          onClick={() => onRemove(value.id)}>Remove victim</button>
      )}
    </aside>
  )
}
