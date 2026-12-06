import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Ambulance, Camera, Cross, Gauge, GitFork, MapPinned, Maximize, Minimize, Pause, Play, ScanLine, Boxes,
  RotateCcw, Route, ShieldPlus, SkipForward, TrafficCone, TreePine, TriangleAlert,
  UserRound, ZoomIn, ZoomOut,
} from 'lucide-react'
import Panel from '../components/command/Panel.jsx'
import CityCanvas from './CityCanvas.jsx'
import CityInspection, { CityHover } from './CityInspection.jsx'
import { priorityNames } from '../components/reasoning/presentation.js'
import { canStartExecution } from '../components/execution/presentation.js'
import { allocationMarks } from './allocationOverlay.js'

const routeColors = [0x49e5e1, 0xffba67, 0xc9a3ff, 0xa8ee75, 0xff8fb0]

const legendItems = [
  { label: 'Hospital', icon: Cross, tone: 'critical' },
  { label: 'Rescue station', icon: ShieldPlus, tone: 'cyan' },
  { label: 'Rescue vehicle', icon: Ambulance, tone: 'blue' },
  { label: 'Park', icon: TreePine, tone: 'positive' },
  { label: 'Victim', icon: UserRound, tone: 'critical' },
  { label: 'Disaster zone', icon: TriangleAlert, tone: 'critical' },
  { label: 'Blocked road', icon: TrafficCone, tone: 'amber' },
]

const cameraControls = [
  { label: 'Zoom in', icon: ZoomIn, action: 'zoomIn' },
  { label: 'Zoom out', icon: ZoomOut, action: 'zoomOut' },
  { label: 'Reset camera', icon: Camera, action: 'fit' },
]

function MapLegend() {
  return (
    <div className="map-legend interactive-map-legend" aria-label="Map legend">
      <strong>Map legend</strong>
      <ul>
        {legendItems.map(({ label, icon: Icon, tone }) => (
          <li key={label} data-tone={tone}>
            <Icon size={16} aria-hidden="true" />
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SimulationToolbar({ live, fullscreen, onFullscreen, ready, controller, network, onNetwork, zoom,
  canShowPriority, showPriority, setShowPriority, canShowAllocation, showAllocation, setShowAllocation,
  canShowRoutes, showRoutes, setShowRoutes, execution, routing }) {
  const button = useRef(null)
  const fullscreenLabel = fullscreen ? 'Exit fullscreen simulation' : 'Fullscreen simulation'
  const state = execution?.state
  const running = state?.status === 'running'
  const controls = [
    { label: execution?.locked ? 'Resume Mission' : 'Start Rescue Mission', icon: Play,
      enabled: !running && (execution?.locked || canStartExecution(state, routing)), action: () => execution.play(routing) },
    { label: 'Pause Mission', icon: Pause, enabled: running, action: execution?.pause },
    { label: 'Step Mission', icon: SkipForward, enabled: state?.status === 'paused', action: execution?.step },
    { label: 'Reset Mission', icon: RotateCcw, enabled: state?.wave > 0, action: execution?.reset },
  ]

  useEffect(() => {
    if (fullscreen) button.current?.focus()
  }, [fullscreen])

  return (
    <div className="simulation-toolbar" role="group" aria-label="Simulation controls">
      {live && controls.map(({ label, icon: Icon, enabled, action }) =>
        <button key={label} className="icon-button" type="button" aria-label={label} title={label}
          disabled={!enabled || Boolean(execution.busy)} onClick={action}><Icon size={17} aria-hidden="true" /></button>)}
      {live && <label className="icon-button rescue-speed"><Gauge size={16} aria-hidden="true" />
        <select aria-label="Rescue speed" value={state?.speed ?? 1} disabled={!state || Boolean(execution.busy)}
          onChange={(event) => execution.speed(Number(event.target.value))}>
          {[0.25, 0.5, 1, 2, 4].map((speed) => <option value={speed} key={speed}>{speed}×</option>)}
        </select>
      </label>}
      {cameraControls.map(({ label, icon: Icon, action }) => (
        <button className="icon-button" type="button" key={action} aria-label={label} title={label}
          disabled={!ready} onClick={() => controller.current?.[action]()}>
          <Icon size={17} aria-hidden="true" />
        </button>
      ))}
      <output className="camera-scale" aria-label="Camera zoom" aria-live="off">{ready ? `${zoom}%` : '—'}</output>
      <button type="button" className="icon-button network-toggle" aria-pressed={network} disabled={!ready}
        onClick={() => onNetwork(!network)}>
        <GitFork size={15} aria-hidden="true" /> Road Network
      </button>
      {canShowPriority && <button type="button" className="icon-button priority-overlay-toggle" aria-pressed={showPriority}
        disabled={!ready} onClick={() => setShowPriority(!showPriority)}>
        <ScanLine size={15} aria-hidden="true" /> AI Priority
      </button>}
      {canShowAllocation && <button type="button" className="icon-button allocation-overlay-toggle"
        aria-pressed={showAllocation} disabled={!ready} onClick={() => setShowAllocation(!showAllocation)}>
        <Boxes size={15} aria-hidden="true" /> Resource Allocation
      </button>}
      {live && <button type="button" className="icon-button network-toggle" aria-pressed={canShowRoutes && showRoutes}
        disabled={!ready || !canShowRoutes} title={canShowRoutes ? undefined : 'Generate a feasible route to show it here'}
        onClick={() => setShowRoutes(!showRoutes)}>
        <Route size={15} aria-hidden="true" /> Rescue Routes
      </button>}
      {live && <button className="icon-button viewport-fullscreen" type="button" ref={button}
        aria-label={fullscreenLabel} title={fullscreenLabel} onClick={onFullscreen}>
        {fullscreen ? <Minimize size={17} aria-hidden="true" /> : <Maximize size={17} aria-hidden="true" />}
      </button>}
    </div>
  )
}

const editInstructions = {
  block: 'Select a road to block it.',
  reopen: 'Select a blocked road to reopen it.',
  victim: 'Select a street or nearby sidewalk to place the victim.',
}

function EnvironmentTools({ mode, onMode, severity, onSeverity, busy, locked }) {
  return (
    <div className="environment-tools" data-editing={mode !== 'inspect'} aria-label="Environment editing">
      <label>
        <span>Map mode</span>
        <select value={mode} onChange={(event) => onMode(event.target.value)} disabled={busy}>
          <option value="inspect">Inspect</option>
          <option value="block">Block road</option>
          <option value="reopen">Reopen road</option>
          <option value="victim" disabled={locked}>Add victim</option>
        </select>
      </label>
      {mode === 'victim' && (
        <label>
          <span>Injury severity</span>
          <select value={severity} onChange={(event) => onSeverity(event.target.value)} disabled={busy}>
            <option value="critical">Critical</option>
            <option value="moderate">Moderate</option>
            <option value="minor">Minor</option>
          </select>
        </label>
      )}
      {mode !== 'inspect' && (
        <button className="command-button" type="button" onClick={() => onMode('inspect')}>Cancel edit</button>
      )}
    </div>
  )
}

export default function SimulationViewport({
  city, simulation, reducedMotion, live = false, fullscreen = false, onFullscreen, initialMode = 'inspect',
  reasoning, showPriority, setShowPriority, focus, plan, showAllocation, setShowAllocation,
  routePlan, showRoutes, setShowRoutes, isolateRoute, routing, execution,
}) {
  const controller = useRef(null)
  const [ready, setReady] = useState(false)
  const [zoom, setZoom] = useState(100)
  const [network, setNetwork] = useState(false)
  const [hovered, setHovered] = useState(null)
  const [selection, setSelection] = useState(null)
  const [editing, setEditing] = useState(() => ({ mode: initialMode, scenarioId: simulation.scenario?.id }))
  const [severity, setSeverity] = useState('moderate')
  const [editFeedback, setEditFeedback] = useState(null)
  const executionState = execution?.state
  const executionAgents = executionState?.agents
  const overlayId = routePlan?.id ?? executionState?.route_plan_id
  const [routeFilter, setRouteFilter] = useState(() => ({ planId: overlayId, ambulance: isolateRoute ?? '' }))
  const scenario = simulation.scenario
  const complete = reasoning?.status === 'complete'
  const priorities = useMemo(() => complete && showPriority
    ? new Map(reasoning.victims.map((victim) => [victim.id, victim.priority])) : null, [complete, reasoning, showPriority])
  const allocations = useMemo(() => plan && showAllocation ? allocationMarks(plan) : null, [plan, showAllocation])
  const availableRoutes = useMemo(() => {
    if (routePlan) return routePlan.missions.flatMap((mission, index) => mission.failure ? [] :
      [{ ...mission, color: routeColors[index % routeColors.length] }])
    if (!live) return []
    return executionAgents?.filter((agent) => agent.stops_total).map((agent, index) => ({
      ambulance_id: agent.id, color: routeColors[index % routeColors.length],
      node_ids: agent.remaining_node_ids, road_ids: agent.remaining_road_ids,
      completed_nodes: agent.completed_node_ids, completed_roads: agent.completed_road_ids,
      stops: [{ kind: 'origin', node_id: agent.completed_node_ids[0] },
        ...agent.remaining_stops.map((stop, order) => ({ ...stop, number: agent.stops_done + order + 1 }))],
    })) ?? []
  }, [executionAgents, live, routePlan])
  const isolated = routeFilter.planId === overlayId ? routeFilter.ambulance : ''
  const visibleRoutes = useMemo(() => showRoutes && availableRoutes.length
    ? availableRoutes.filter((route) => !isolated || route.ambulance_id === isolated) : null,
  [availableRoutes, isolated, showRoutes])
  const focusId = focus && focus.scenario_id === scenario?.id && (focus.live || focus.revision === simulation.revision)
    ? focus.id : null
  const inspectedAgent = selection?.type === 'vehicle' && executionAgents?.find((agent) => agent.id === selection.value.id)
  const selectedReason = complete && selection && (selection.type === 'victim'
    ? reasoning.victims.find((victim) => victim.id === selection.value.id)
    : selection.type === 'hospital' && reasoning.hospitals.find((hospital) => hospital.id === selection.value.id))
  const mode = live && scenario && editing.scenarioId === scenario.id &&
    (!execution?.locked || editing.mode !== 'victim') ? editing.mode : 'inspect'
  const message = editFeedback?.scenarioId === scenario?.id ? editFeedback?.message : ''
  const label = <span className="preview-label">{city.data?.name ?? 'City environment'}</span>

  function changeMode(nextMode) {
    simulation.clearError()
    setEditFeedback(null)
    setEditing({ mode: nextMode, scenarioId: scenario?.id })
    controller.current?.clear()
  }

  async function edit({ road, location }) {
    if (!simulation.ready || simulation.busy || !scenario) return
    setEditFeedback(null)
    if (mode === 'victim') {
      const result = await simulation.addVictim(location, severity)
      if (result) setEditFeedback({ scenarioId: scenario.id, message: `Victim ${result.scenario.victims.at(-1).id} added.` })
      return
    }
    if (!road) {
      setEditFeedback({ scenarioId: scenario.id, message: 'Select the surface of a road.' })
      return
    }
    const blocked = mode === 'block'
    if (scenario.blocked_road_ids.includes(road) === blocked) {
      setEditFeedback({ scenarioId: scenario.id, message: `Road ${road} is already ${blocked ? 'blocked' : 'open'}.` })
      return
    }
    const result = await simulation.changeRoad(road, blocked)
    if (result) setEditFeedback({ scenarioId: scenario.id, message: `Road ${road} ${blocked ? 'blocked' : 'reopened'}.` })
  }

  return (
    <Panel title={live ? 'Simulation Viewport' : 'City Environment'} icon={MapPinned} action={label}
      className="simulation-viewport interactive-viewport">
      <SimulationToolbar live={live} fullscreen={fullscreen} onFullscreen={onFullscreen}
        ready={ready && city.status === 'ready'} controller={controller} network={network} onNetwork={setNetwork} zoom={zoom}
        canShowPriority={complete} showPriority={showPriority} setShowPriority={setShowPriority}
        canShowAllocation={Boolean(plan)} showAllocation={showAllocation} setShowAllocation={setShowAllocation}
        canShowRoutes={availableRoutes.length > 0} showRoutes={showRoutes} setShowRoutes={setShowRoutes}
        execution={execution} routing={routing} />
      {live && execution.error && <p className="allocation-error" role="alert">{execution.error}</p>}
      {live && scenario && <EnvironmentTools mode={mode} onMode={changeMode}
        severity={severity} onSeverity={setSeverity} busy={simulation.busy || !simulation.ready} locked={execution.locked} />}
      <div className="city-frame">
        {city.status === 'loading' && <p className="city-map-state" role="status">Loading city data…</p>}
        {city.status === 'error' && (
          <div className="city-map-state">
            <p role="alert">Could not load city data. Check the backend connection.</p>
            <button className="command-button" type="button" onClick={city.retry}>Retry city data</button>
          </div>
        )}
        {city.data && <CityCanvas city={city.data} roadNetwork={network} reducedMotion={reducedMotion}
          controller={controller} onHover={setHovered} onSelect={setSelection} onZoom={setZoom} onReady={setReady}
          scenario={scenario} mode={mode} onEdit={edit} priorities={priorities} allocations={allocations} routes={visibleRoutes}
          focusId={focusId} focusType={focus?.type ?? 'victim'} execution={executionState} />}
        {city.data && hovered && !selection && mode === 'inspect' && <CityHover entity={hovered} />}
        {city.data && selection && <CityInspection selection={selection} reasoning={selectedReason} plan={plan}
          agent={inspectedAgent} onClear={() => controller.current?.clear()}
          onRemove={live && !execution.locked ? simulation.removeVictim : undefined} busy={simulation.busy || !simulation.ready} />}
        {city.data && (simulation.error || mode !== 'inspect') && (
          <div className="map-edit-status" role={simulation.error ? 'alert' : 'status'}>
            <span>{simulation.error || message || editInstructions[mode]}</span>
            {simulation.error && <button className="command-button" type="button"
              onClick={simulation.retry} disabled={simulation.busy}>Retry scenario status</button>}
          </div>
        )}
      </div>
      {priorities && <div className="priority-map-key" aria-label="AI Priority legend">
        {Object.entries(priorityNames).map(([level, name]) => <span data-priority={level} key={level}>{level} {name}</span>)}
      </div>}
      {allocations && <div className="priority-map-key" aria-label="Resource Allocation legend">
        <strong>Planned groups</strong>
        {[...allocations.vehicles].map(([id, color]) => <span key={id}
          style={{ color: `#${color.toString(16).padStart(6, '0')}` }}>◆ {id}</span>)}
        <span>◇ Unassigned</span>
      </div>}
      {visibleRoutes && <div className="priority-map-key route-map-key" aria-label="Rescue Routes legend">
        <label>Routes <select aria-label="Ambulance route" value={isolated}
          onChange={(event) => setRouteFilter({ planId: overlayId, ambulance: event.target.value })}>
          <option value="">All ambulances</option>
          {availableRoutes.map(({ ambulance_id }) => <option key={ambulance_id}>{ambulance_id}</option>)}
        </select></label>
        {visibleRoutes.map(({ ambulance_id, color }) => <span className="route-map-color" key={ambulance_id}
          style={{ '--route-color': `#${color.toString(16).padStart(6, '0')}` }}>{ambulance_id}</span>)}
        <span>O Origin · 1, 2 Pickups · H Hospital</span>
        {executionState?.wave > 0 && !routePlan && <span>Faint lines show completed segments</span>}
      </div>}
      <MapLegend />
    </Panel>
  )
}
