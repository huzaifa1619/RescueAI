import { useState } from 'react'
import { Ambulance, ChartNoAxesColumnIncreasing, ClipboardCheck, ClipboardList, Trash2 } from 'lucide-react'
import { Link, useOutletContext } from 'react-router'
import { EmptyState, PageHeader } from '../components/command/DashboardPanels.jsx'
import Panel from '../components/command/Panel.jsx'
import AllocationComparison from '../components/allocation/AllocationComparison.jsx'
import { AllocationResources, VictimAssignments } from '../components/allocation/PlanTables.jsx'
import { planNames, searchNames, solverNames } from '../components/allocation/presentation.js'
import { useConstraints } from '../components/allocation/useConstraints.js'
import RoutePlanning from '../components/routing/RoutePlanning.jsx'
import { ExecutionPanel } from '../components/execution/AgentPanels.jsx'
import WorkflowNotice from '../components/command/WorkflowNotice.jsx'

const pendingMessages = {
  solve: 'Generating a rescue plan…',
  compare: 'Comparing the three solvers…',
  accept: 'Accepting the plan for routing…',
  clear: 'Clearing the rescue plan…',
}

function operationalResources(city, simulation) {
  const scenario = simulation.scenario
  return {
    vehicles: (city.data?.rescue_vehicles ?? []).map((vehicle) => ({
      ...vehicle, available: scenario?.available_vehicle_ids.includes(vehicle.id) ?? true,
      road_node: scenario?.vehicle_road_nodes[vehicle.id] ?? vehicle.road_node,
      victim_ids: [], hospital_id: null,
    })),
    hospitals: (simulation.hospitals ?? []).map((hospital) => ({
      ...hospital,
      id: hospital.hospital_id,
      eligibility: hospital.accepts_rescues && hospital.status !== 'closed' && hospital.available_capacity > 0
        ? (hospital.status === 'limited' ? 'eligible_limited' : 'eligible') : 'ineligible',
      planned_arrivals: 0, projected_remaining: hospital.available_capacity, ambulance_ids: [], victim_ids: [],
    })),
  }
}

function planningMessage(simulation, connection, state, busy) {
  if (busy) return pendingMessages[busy] ?? 'Updating rescue allocation…'
  if (connection.status === 'offline') return 'Backend offline. Reconnect before planning.'
  if (!simulation.ready) return 'Waiting for confirmed scenario state.'
  if (!simulation.scenario) return 'Generate a scenario in Disaster Control to start planning.'
  if (state?.status === 'invalidated') return 'The scenario changed. Generate a new rescue plan for the current revision.'
  if (state?.status === 'accepted') return 'Plan accepted for future routing. Operational capacity and vehicle state are unchanged.'
  if (state?.status === 'proposed') return state.plan?.assigned_count
    ? 'Review the proposed assignments before accepting the plan for routing.'
    : 'No feasible assignments are available. Review road access and resources before replanning.'
  if (state?.reasoning_ready === false) return 'Scenario reasoning will refresh before the next allocation search.'
  return 'Generate a rescue plan for the current scenario.'
}

export default function RescueTeamsPage() {
  const { allocation, simulation, city, connection, routing, setRouteOverlay, execution } = useOutletContext()
  const { state, canRun, busy, error, comparison } = allocation
  const [mode, setMode] = useState(() => state?.plan?.mode ?? 'mrv_degree')
  const { constraints } = useConstraints()
  const plan = state?.plan
  const source = plan ?? { scenario_id: simulation.scenario?.id, revision: simulation.revision }
  const { vehicles, hospitals } = plan ?? operationalResources(city, simulation)
  const availableBeds = hospitals.filter((hospital) => hospital.eligibility !== 'ineligible')
    .reduce((sum, hospital) => sum + hospital.available_capacity, 0)
  const assignedCount = plan?.assigned_count ?? plan?.assignments.length
  const unassignedCount = plan?.unassigned_count ?? plan?.unassigned.length
  const metrics = [
    ['Available ambulances', city.data ? vehicles.filter((vehicle) => vehicle.available).length : '—'],
    ['Assigned victims', assignedCount ?? '—'],
    ['Unassigned victims', unassignedCount ?? '—'],
    ['Eligible hospitals', simulation.ready ? hospitals.filter((hospital) => hospital.eligibility !== 'ineligible').length : '—'],
    ['Planned bed usage', simulation.ready ? `${assignedCount ?? 0} / ${availableBeds}` : '—'],
    ['Allocation status', execution.locked ? 'In use by active wave' :
      planNames[state?.status] ?? (simulation.scenario ? 'Plan required' : 'No active scenario')],
  ]

  return (
    <div className="command-page allocation-page">
      <div className="allocation-heading">
        <PageHeader title="Rescue Teams">Plan one dispatch wave for waiting victims, available ambulances, and eligible hospitals.</PageHeader>
        <Link className="command-button" to="/ai-analytics" state={{ allocationSection: 'CSP Overview' }}>
          <ChartNoAxesColumnIncreasing size={16} aria-hidden="true" /> Open CSP Analytics
        </Link>
      </div>
      <WorkflowNotice />
      <ExecutionPanel execution={execution} route={routing} hospitals={simulation.hospitals ?? []} />
      <Panel title="Resource Allocation" icon={ClipboardList} className="allocation-panel">
        <dl className="allocation-metrics" aria-label="Allocation summary">{metrics.map(([label, value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <div className="allocation-controls">
          <label><span>Solver mode</span><select value={mode} disabled={Boolean(busy)} onChange={(event) => setMode(event.target.value)}>
            {Object.entries(solverNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <button type="button" className="command-button allocation-primary" disabled={!canRun || Boolean(busy)} onClick={() => allocation.solve(mode)}>
            <ClipboardList size={16} aria-hidden="true" /> Generate Rescue Plan
          </button>
          <button type="button" className="command-button" disabled={!canRun || Boolean(busy)} onClick={() => allocation.compare()}>
            <ChartNoAxesColumnIncreasing size={16} aria-hidden="true" /> Compare Solvers
          </button>
          <button type="button" className="command-button" disabled={!canRun || !assignedCount || state?.status === 'accepted' || Boolean(busy)}
            onClick={() => allocation.accept(plan.id)}><ClipboardCheck size={16} aria-hidden="true" /> Accept Plan</button>
          <button type="button" className="command-button" disabled={!canRun || !plan || Boolean(busy)}
            onClick={() => allocation.clear(plan.id)}><Trash2 size={16} aria-hidden="true" /> Clear Plan</button>
        </div>
        <p role="status" className="allocation-status">{execution.locked
          ? 'The active rescue wave is using its accepted allocation.'
          : planningMessage(simulation, connection, state, busy)}</p>
        {error && <p className="allocation-error" role="alert">{error}</p>}
        {plan && <div className="allocation-plan-outcome">
          <span className="allocation-badge" data-tone={plan.status === 'limit_reached' ? 'caution' : 'ready'}>{searchNames[plan.status]}</span>
          <span>Scenario revision {plan.revision} · {solverNames[plan.mode]}</span>
          {plan.validation?.length > 0 && <details>
            <summary>{plan.validation.filter((check) => check.ok).length} of {plan.validation.length} constraints passed</summary>
            <ul className="allocation-check-list">{plan.validation.map((check) => <li key={check.id} data-check={check.ok ? 'pass' : 'fail'}>
              {check.id} · {check.message}
            </li>)}</ul>
          </details>}
        </div>}
      </Panel>
      <RoutePlanning routing={routing} showRoutes={() => setRouteOverlay(true)} executing={execution.locked} />
      {simulation.scenario || vehicles.length ? <AllocationResources key={`resources-${plan?.id ?? simulation.revision}`}
        source={source} vehicles={vehicles} hospitals={hospitals} constraints={constraints} /> :
        <Panel title="Team Overview" icon={Ambulance}>
          <EmptyState icon={Ambulance} title="No rescue plan yet"><Link to="/disaster-control">Open Disaster Control</Link></EmptyState>
        </Panel>}
      {plan && <VictimAssignments key={`victims-${plan.id}`} plan={plan} constraints={constraints} />}
      {comparison && <AllocationComparison comparison={comparison} />}
    </div>
  )
}
