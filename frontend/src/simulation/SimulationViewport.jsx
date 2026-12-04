import { useEffect, useRef, useState } from 'react'
import {
  Ambulance, Camera, Cross, Gauge, GitFork, MapPinned, Maximize, Minimize, Pause, Play,
  RotateCcw, ShieldPlus, SkipForward, TrafficCone, TreePine, TriangleAlert,
  UserRound, ZoomIn, ZoomOut,
} from 'lucide-react'
import Panel from '../components/command/Panel.jsx'
import CityCanvas from './CityCanvas.jsx'
import CityInspection, { CityHover } from './CityInspection.jsx'

const legendItems = [
  { label: 'Hospital', icon: Cross, tone: 'critical' },
  { label: 'Rescue station', icon: ShieldPlus, tone: 'cyan' },
  { label: 'Rescue vehicle', icon: Ambulance, tone: 'blue' },
  { label: 'Park', icon: TreePine, tone: 'positive' },
  { label: 'Victim', icon: UserRound, tone: 'blue', future: true },
  { label: 'Disaster zone', icon: TriangleAlert, tone: 'critical', future: true },
  { label: 'Blocked road', icon: TrafficCone, tone: 'amber', future: true },
]

const reservedControls = [
  { label: 'Start simulation', icon: Play },
  { label: 'Pause simulation', icon: Pause },
  { label: 'Resume simulation', icon: SkipForward },
  { label: 'Reset simulation', icon: RotateCcw },
  { label: 'Simulation speed', icon: Gauge, text: '1×' },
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
        {legendItems.map(({ label, icon: Icon, tone, future }) => (
          <li key={label} data-tone={tone}>
            <Icon size={16} aria-hidden="true" />
            <span>{label}{future && <small>Future</small>}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SimulationToolbar({ live, fullscreen, onFullscreen, ready, controller, network, onNetwork, zoom }) {
  const button = useRef(null)
  const fullscreenLabel = fullscreen ? 'Exit fullscreen simulation' : 'Fullscreen simulation'

  useEffect(() => {
    if (fullscreen) button.current?.focus()
  }, [fullscreen])

  return (
    <div className="simulation-toolbar" role="group" aria-label="Simulation controls">
      {live && reservedControls.map(({ label, icon: Icon, text }) => (
        <span className="reserved-control" key={label} title={`${label} · available in a future module`}>
          <button className="icon-button" type="button" aria-label={label} disabled>
            <Icon size={17} aria-hidden="true" />{text}
          </button>
        </span>
      ))}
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
      {live && <button className="icon-button viewport-fullscreen" type="button" ref={button}
        aria-label={fullscreenLabel} title={fullscreenLabel} onClick={onFullscreen}>
        {fullscreen ? <Minimize size={17} aria-hidden="true" /> : <Maximize size={17} aria-hidden="true" />}
      </button>}
    </div>
  )
}

export default function SimulationViewport({ city, reducedMotion, live = false, fullscreen = false, onFullscreen }) {
  const controller = useRef(null)
  const [ready, setReady] = useState(false)
  const [zoom, setZoom] = useState(100)
  const [network, setNetwork] = useState(false)
  const [hovered, setHovered] = useState(null)
  const [selection, setSelection] = useState(null)
  const label = <span className="preview-label">{city.data?.name ?? 'City environment'}</span>

  return (
    <Panel title={live ? 'Simulation Viewport' : 'City Environment'} icon={MapPinned} action={label}
      className="simulation-viewport interactive-viewport">
      <SimulationToolbar live={live} fullscreen={fullscreen} onFullscreen={onFullscreen}
        ready={ready && city.status === 'ready'} controller={controller} network={network} onNetwork={setNetwork} zoom={zoom} />
      <div className="city-frame">
        {city.status === 'loading' && <p className="city-map-state" role="status">Loading city data…</p>}
        {city.status === 'error' && (
          <div className="city-map-state">
            <p role="alert">Could not load city data. Check the backend connection.</p>
            <button className="command-button" type="button" onClick={city.retry}>Retry city data</button>
          </div>
        )}
        {city.data && <CityCanvas city={city.data} roadNetwork={network} reducedMotion={reducedMotion}
          controller={controller} onHover={setHovered} onSelect={setSelection} onZoom={setZoom} onReady={setReady} />}
        {city.data && hovered && !selection && <CityHover entity={hovered} />}
        {city.data && selection && <CityInspection selection={selection} onClear={() => controller.current?.clear()} />}
      </div>
      <MapLegend />
    </Panel>
  )
}
