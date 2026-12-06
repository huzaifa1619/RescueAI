import { useLocation, useOutletContext } from 'react-router'
import {
  MissionStatus, PageHeader, StatisticsStrip,
} from '../components/command/DashboardPanels.jsx'
import EventLog from '../components/command/EventLog.jsx'
import WorkflowNotice from '../components/command/WorkflowNotice.jsx'
import { AgentSummary } from '../components/execution/AgentPanels.jsx'
import SimulationViewport from '../simulation/SimulationViewport.jsx'

export default function SimulationPage() {
  const { events, logOptions, setLogOptions, city, simulation, interfaceSettings, fullscreen, toggleFullscreen,
    reasoning, priorityOverlay, setPriorityOverlay, allocation, allocationOverlay, setAllocationOverlay,
    routing, routeOverlay, setRouteOverlay, execution } = useOutletContext()
  const { edit, focus, isolateRoute } = useLocation().state ?? {}

  return (
    <div className="command-page map-page simulation-page" data-disaster-active={Boolean(simulation.scenario)}
      data-executed={Boolean(execution.state?.wave)}>
      {!fullscreen && <PageHeader title="Live Simulation">City viewport and mission monitoring.</PageHeader>}
      {!fullscreen && <WorkflowNotice />}
      <div className="map-workspace simulation-workspace">
        <SimulationViewport city={city} simulation={simulation} reducedMotion={interfaceSettings.preferences.reducedMotion}
          live fullscreen={fullscreen} onFullscreen={toggleFullscreen} initialMode={edit} focus={focus}
          reasoning={reasoning.result} showPriority={priorityOverlay} setShowPriority={setPriorityOverlay}
          plan={allocation.state.plan} showAllocation={allocationOverlay} setShowAllocation={setAllocationOverlay}
          routePlan={routing.plan} routing={routing}
          showRoutes={routeOverlay} setShowRoutes={setRouteOverlay} isolateRoute={isolateRoute} execution={execution} />
        {!fullscreen && (
          <aside className="mission-rail" aria-label="Simulation information">
            <StatisticsStrip city={city.data} scenario={simulation.scenario} compact />
            <MissionStatus scenario={simulation.scenario} execution={execution.state} />
            <AgentSummary state={execution.state} />
            <EventLog events={events} options={logOptions} setOptions={setLogOptions} />
          </aside>
        )}
      </div>
    </div>
  )
}
