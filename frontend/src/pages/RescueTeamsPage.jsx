import { useState } from 'react'
import { Ambulance, UsersRound } from 'lucide-react'
import { EmptyState, PageHeader } from '../components/command/DashboardPanels.jsx'
import Panel from '../components/command/Panel.jsx'

const filters = ['All statuses', 'Available', 'Dispatched', 'Transporting']
const columns = ['Rescue team', 'Assigned victim', 'Destination hospital', 'Carrying capacity', 'Mission status']

export default function RescueTeamsPage() {
  const [status, setStatus] = useState(filters[0])
  const filter = (
    <label className="team-filter">
      <span>Team status</span>
      <select value={status} onChange={(event) => setStatus(event.target.value)}>
        {filters.map((value) => <option key={value}>{value}</option>)}
      </select>
    </label>
  )

  return (
    <div className="command-page">
      <PageHeader title="Rescue Teams">Monitor team assignments, transport capacity, and mission status.</PageHeader>
      <Panel title="Team Overview" icon={UsersRound} action={filter} className="team-panel">
        <div className="team-columns" aria-hidden="true">
          {columns.map((column) => <span key={column}>{column}</span>)}
        </div>
        <EmptyState icon={Ambulance} title={status === filters[0] ? 'No rescue teams assigned' : `No teams with status: ${status}`}>
          Team details, assigned victims, destination hospitals, and carrying capacity will appear when teams are assigned.
        </EmptyState>
      </Panel>
    </div>
  )
}
