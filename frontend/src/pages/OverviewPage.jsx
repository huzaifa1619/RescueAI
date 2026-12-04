import { useOutletContext } from 'react-router'
import { DecisionLog, MissionStatus, PageHeader, StatisticsStrip } from '../components/command/DashboardPanels.jsx'
import SimulationViewport from '../simulation/SimulationViewport.jsx'

export default function OverviewPage() {
  const { events, city, interfaceSettings } = useOutletContext()

  return (
    <div className="command-page map-page overview-page">
      <PageHeader title="System Overview">System status, mission parameters, and operational activity.</PageHeader>
      <StatisticsStrip city={city.data} />
      <div className="map-workspace overview-workspace">
        <SimulationViewport city={city} reducedMotion={interfaceSettings.preferences.reducedMotion} />
        <aside className="mission-rail" aria-label="Mission information">
          <MissionStatus />
          <DecisionLog events={events} />
        </aside>
      </div>
    </div>
  )
}
