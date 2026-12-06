import { useCallback, useEffect, useMemo, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { useAllocation } from '../hooks/useAllocation.js'
import { useBackendHealth } from '../hooks/useBackendHealth.js'
import { useCity } from '../hooks/useCity.js'
import { useExecution } from '../hooks/useExecution.js'
import { useInterfacePreferences } from '../hooks/useInterfacePreferences.js'
import { useReasoning } from '../hooks/useReasoning.js'
import { useRouting } from '../hooks/useRouting.js'
import { useScenario } from '../hooks/useScenario.js'
import { useSystemEvents } from '../hooks/useSystemEvents.js'
import { canStartExecution } from '../components/execution/presentation.js'
import { MobileNavigation, Sidebar } from './Sidebar.jsx'
import StatusBar from './StatusBar.jsx'
import Topbar from './Topbar.jsx'
import '../styles/command-center.css'
import '../styles/city.css'
import '../styles/scenario.css'
import '../styles/event-log.css'
import '../styles/reasoning.css'
import '../styles/allocation.css'

export default function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [logOptions, setLogOptions] = useState({ category: '', followLatest: true })
  const [priorityOverlay, setPriorityOverlay] = useState(false)
  const [allocationOverlay, setAllocationOverlay] = useState(false)
  const [routeOverlay, setRouteOverlay] = useState(false)
  const connection = useBackendHealth()
  const city = useCity(connection.status)
  const simulation = useScenario(connection.status)
  const execution = useExecution(simulation, connection.status)
  const planningSimulation = { ...simulation, busy: simulation.busy || execution.locked }
  const reasoningEvent = simulation.events.find(({ category }) => category === 'AI Reasoning')?.id
  const allocationEvent = simulation.events.find(({ category }) => category === 'CSP Allocation')?.id
  const reasoning = useReasoning(simulation, connection.status, reasoningEvent)
  const allocation = useAllocation(planningSimulation, connection.status, reasoning.result?.status === 'complete', allocationEvent)
  const routing = useRouting(planningSimulation, connection.status, allocation.state)
  const routeReady = canStartExecution(execution.state, routing)
  const interfaceSettings = useInterfacePreferences()
  const systemEvents = useSystemEvents(connection.status, city.data)
  const events = useMemo(() => [
    ...simulation.events.map((event) => ({ ...event, time: new Date(event.created_at), category: event.category ?? 'Environment' })),
    ...systemEvents,
  ].sort((a, b) => b.time - a.time), [simulation.events, systemEvents])
  const location = useLocation()
  const navigate = useNavigate()
  const { preferences, setPreference } = interfaceSettings
  const onSimulationPage = location.pathname === '/simulation'
  const fullscreen = onSimulationPage && new URLSearchParams(location.search).get('view') === 'fullscreen'
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  const exitFullscreen = useCallback(() => {
    navigate('/simulation', { replace: true })
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }, [navigate])

  function enterFullscreen() {
    navigate('/simulation?view=fullscreen', { replace: onSimulationPage })
    document.documentElement.requestFullscreen?.().catch(() => {})
  }

  useEffect(() => {
    if (!fullscreen) {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      return
    }

    function onFullscreenChange() {
      if (!document.fullscreenElement) exitFullscreen()
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') exitFullscreen()
    }

    document.addEventListener('fullscreenchange', onFullscreenChange)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [fullscreen, exitFullscreen])

  return (
    <div
      className="command-center"
      data-sidebar={preferences.collapsed ? 'collapsed' : 'expanded'}
      data-density={preferences.density}
      data-motion={preferences.reducedMotion ? 'reduced' : 'system'}
      data-fullscreen={fullscreen}
    >
      {!fullscreen && (
        <>
          <a href="#command-workspace" className="skip-workspace">Skip to workspace</a>
          <Topbar
            connection={connection}
            active={Boolean(simulation.scenario)}
            execution={execution.state}
            routeReady={routeReady}
            onFullscreen={enterFullscreen}
            drawerOpen={drawerOpen}
            onOpenDrawer={() => setDrawerOpen(true)}
          />
          <Sidebar collapsed={preferences.collapsed} onToggle={() => setPreference('collapsed', !preferences.collapsed)} />
          <MobileNavigation open={drawerOpen} onClose={closeDrawer} />
        </>
      )}
      <main id="command-workspace" className="command-workspace" tabIndex={-1}>
        <Outlet context={{
          connection, city, simulation, interfaceSettings, events, logOptions, setLogOptions, fullscreen,
          reasoning, priorityOverlay, setPriorityOverlay, allocation, allocationOverlay, setAllocationOverlay,
          routing, routeOverlay, setRouteOverlay, execution,
          toggleFullscreen: fullscreen ? exitFullscreen : enterFullscreen,
        }} />
      </main>
      {!fullscreen && <StatusBar connection={connection} active={Boolean(simulation.scenario)}
        execution={execution.state} routeReady={routeReady} />}
    </div>
  )
}
