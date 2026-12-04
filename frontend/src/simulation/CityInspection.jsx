import { X } from 'lucide-react'

const labels = {
  building: 'Building', hospital: 'Hospital', station: 'Rescue station',
  vehicle: 'Rescue vehicle', road: 'Road', node: 'Intersection',
}

function inspectionFields(type, item) {
  switch (type) {
    case 'hospital': return [['Available beds', `${item.available_capacity} / ${item.total_capacity}`], ['Road access', item.road_node]]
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
    default: return [['Type', item.kind], ['Height', `${item.height} m`], ['Road access', item.road_node]]
  }
}

export function CityHover({ entity }) {
  const { type, value } = entity
  const [, detail] = inspectionFields(type, value)[0]
  const status = type === 'hospital' ? `${detail} beds available` : detail
  return (
    <div className="city-hover">
      <strong>{value.id} · {value.name ?? labels[type]}</strong>
      <span>{status}</span>
    </div>
  )
}

export default function CityInspection({ selection, onClear }) {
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
    </aside>
  )
}
