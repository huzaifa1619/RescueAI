import { useOutletContext } from 'react-router'
import { PageHeader } from '../components/command/DashboardPanels.jsx'
import EventLog from '../components/command/EventLog.jsx'
import WorkflowNotice from '../components/command/WorkflowNotice.jsx'
import { AlgorithmComparison, Intelligence } from '../components/dashboard/Intelligence.jsx'
import { ExecutiveSummary, Fleet, Hospitals, Priorities, RescueProgress, Situation, WaveHistory } from '../components/dashboard/Operations.jsx'
import { useDashboard } from '../hooks/useDashboard.js'
import '../styles/dashboard.css'

export default function OverviewPage() {
  const { events, logOptions, setLogOptions, simulation, execution, connection } = useOutletContext()
  const { data, error } = useDashboard(connection.status, simulation, execution.state)

  return <div className="command-page operational-dashboard">
    <PageHeader title="System Overview" />
    <WorkflowNotice />
    {error && <p className="dashboard-notice" role="alert">{error}</p>}
    {!data && !error && <p className="dashboard-notice" role="status">Loading current operations…</p>}
    {data && <>
      <ExecutiveSummary {...data} />
      <div className="dashboard-grid dashboard-situation">
        <RescueProgress rescue={data.rescue} timeline={data.timeline} />
        <Situation incident={data.incident} rescue={data.rescue} hospitals={data.hospitals} routing={data.routing} />
        <Priorities counts={data.priority_counts} status={data.priority_status} waiting={data.rescue.waiting}
          executionStatus={data.rescue.status} />
      </div>
      <div className="dashboard-grid dashboard-halves">
        <Fleet fleet={data.fleet} />
        <Hospitals hospitals={data.hospitals} remaining={data.beds_remaining} />
      </div>
      <div className="dashboard-grid dashboard-halves dashboard-supplement">
        <Intelligence data={data} />
        <div className="dashboard-secondary">
          <AlgorithmComparison comparison={data.comparison} />
          <WaveHistory waves={data.waves} />
          <EventLog events={events} options={logOptions} setOptions={setLogOptions} title="Recent Operational Activity" previewLimit={6} />
        </div>
      </div>
    </>}
  </div>
}
