import { useOutletContext } from 'react-router'
import { DecisionLog, MissionStatus, PageHeader, StatisticsStrip } from '../components/command/DashboardPanels.jsx'
import SimulationViewport from '../simulation/SimulationViewport.jsx'

export default function OverviewPage() {
  const { events } = useOutletContext()

  return (
    <div className="command-page map-page overview-page">
      <PageHeader title="System Overview">System status, mission parameters, and operational activity.</PageHeader>
      <StatisticsStrip />
      <div className="map-workspace overview-workspace">
        <SimulationViewport />
        <aside className="mission-rail" aria-label="Mission information">
          <MissionStatus />
          <DecisionLog events={events} />
        </aside>
      </div>
    </div>
  )
}
