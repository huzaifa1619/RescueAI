import { X } from 'lucide-react'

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

export default function CityInspection({ selection, onClear, onRemove, busy }) {
  const { type, value } = selection
  return (
    <aside className="city-inspection" aria-label="Selected entity">
      <div className="city-inspection-heading">
        <span>{labels[type]} · {value.id}</span>
        <button type="button" className="icon-button" aria-label="Clear selection" onClick={onClear}>
          <X size={15} aria-hidden="true" />
        </button>
      </div>
      {value.name && <strong>{value.name}</strong>}
      <dl>
        {inspectionFields(type, value).map(([label, detail]) => (
          <div key={label}><dt>{label}</dt><dd>{detail}</dd></div>
        ))}
      </dl>
      {type === 'victim' && onRemove && (
        <button className="command-button remove-victim" type="button" disabled={busy}
          onClick={() => onRemove(value.id)}>Remove victim</button>
      )}
    </aside>
  )
}
