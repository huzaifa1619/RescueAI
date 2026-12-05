import { useOutletContext } from 'react-router'
import { MissionStatus, PageHeader, StatisticsStrip } from '../components/command/DashboardPanels.jsx'
import EventLog from '../components/command/EventLog.jsx'
import SimulationViewport from '../simulation/SimulationViewport.jsx'

export default function OverviewPage() {
  const { events, logOptions, setLogOptions, city, simulation, interfaceSettings, execution } = useOutletContext()

  return (
    <div className="command-page map-page overview-page">
      <PageHeader title="System Overview">System status, mission parameters, and operational activity.</PageHeader>
      <StatisticsStrip city={city.data} scenario={simulation.scenario} />
      <div className="map-workspace overview-workspace">
        <SimulationViewport city={city} simulation={simulation} execution={execution} reducedMotion={interfaceSettings.preferences.reducedMotion} />
        <aside className="mission-rail" aria-label="Mission information">
          <MissionStatus scenario={simulation.scenario} execution={execution.state} />
          <EventLog events={events} options={logOptions} setOptions={setLogOptions} />
        </aside>
      </div>
    </div>
  )
}
