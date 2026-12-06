import { ArrowRight } from 'lucide-react'
import { Link, useLocation, useOutletContext } from 'react-router'
import { canStartExecution } from '../execution/presentation.js'

function nextAction({ connection, simulation, reasoning, allocation, routing, execution }) {
  if (connection.status === 'offline') return {
    title: 'Reconnect the backend', detail: 'Start FastAPI and use Retry backend connection in the header.',
  }
  if (!simulation.ready || connection.status !== 'online') return null
  const scenario = simulation.scenario
  if (!scenario) return {
    title: 'Generate a disaster', detail: 'Choose an incident type, resource levels, and an optional seed.',
    path: '/disaster-control', link: 'Disaster Control',
  }

  const wave = execution.state
  if (execution.locked) {
    const detail = {
      running: 'Follow ambulance movement, pickups, and admissions in Live Simulation.',
      paused: 'Use Resume Mission or Step Mission in Live Simulation.',
      blocked: 'Inspect blocked ambulances and reopen a road when a safe path is available.',
    }
    return {
      title: `Wave ${wave.wave} · ${{ running: 'Running', paused: 'Paused', blocked: 'Awaiting replanning' }[wave.status]}`,
      detail: detail[wave.status], path: '/simulation', link: 'Live Simulation',
    }
  }
  if (scenario.victims.length > 0 && scenario.victims.every(({ status }) => status === 'rescued')) return {
    title: 'Review final analytics', detail: 'All victims have been admitted. Review the wave history and actual hospital use.',
    path: '/', link: 'System Overview',
  }
  if (canStartExecution(wave, routing)) return {
    title: 'Start rescue execution', detail: 'Current routes are accepted. Start from the Live Simulation toolbar or Rescue Teams.',
    path: '/simulation', link: 'Live Simulation',
  }
  if (routing.status === 'generated') return {
    title: 'Accept routes', detail: 'Review pickup order and destinations in Route Planning, then select Accept Routes.',
    path: '/rescue-teams', link: 'Rescue Teams',
  }
  if (['partial', 'failed'].includes(routing.status)) return {
    title: 'Review unavailable routes', detail: 'Inspect the failed legs. Reopen roads or revise the allocation before trying again.',
    path: '/rescue-teams', link: 'Route Planning',
  }
  if (allocation.state.status === 'accepted' && allocation.state.plan?.assigned_count > 0) return {
    title: 'Generate optimized routes', detail: 'Select BFS, UCS, or A* in Route Planning, then select Generate Routes.',
    path: '/rescue-teams', link: 'Route Planning',
  }
  if (allocation.state.plan?.status === 'no_assignable' || wave?.status === 'exhausted') return {
    title: 'Review remaining victims', detail: 'Current road access or resources prevent a feasible assignment. Review closures and capacity.',
    path: '/', link: 'System Overview',
  }
  if (allocation.state.status === 'proposed') return {
    title: 'Accept the rescue allocation', detail: 'Review assignments and projected resource use, then select Accept Plan.',
    path: '/rescue-teams', link: 'Rescue Teams',
  }
  if (wave?.status === 'completed' && scenario.victims.some(({ status }) => status === 'waiting')) return {
    title: 'Generate the next rescue wave', detail: 'Use Generate Next Rescue Wave in Rescue Teams to plan with the remaining resources.',
    path: '/rescue-teams', link: 'Rescue Teams',
  }
  if (!scenario.victims.some(({ status }) => status === 'waiting')) return {
    title: 'Review the incident', detail: 'There are no waiting victims. Add a victim or generate another incident in Disaster Control.',
    path: '/disaster-control', link: 'Disaster Control',
  }
  if (reasoning.result?.status !== 'complete') return {
    title: 'Run AI inference', detail: 'Select Run Inference to classify waiting victims and assess resource eligibility.',
    path: '/ai-analytics', link: 'AI Analytics',
  }
  return {
    title: 'Generate a rescue allocation', detail: 'Use Generate Rescue Plan to assign eligible ambulances and hospitals.',
    path: '/rescue-teams', link: 'Rescue Teams',
  }
}

export default function WorkflowNotice() {
  const next = nextAction(useOutletContext())
  const { pathname } = useLocation()
  if (!next) return null
  return <aside className="workflow-notice" aria-label="Rescue workflow">
    <div><strong>{next.title}</strong><p>{next.detail}</p></div>
    {next.path && next.path !== pathname && <Link to={next.path} className="command-button">
      {next.link}<ArrowRight size={15} aria-hidden="true" />
    </Link>}
  </aside>
}
