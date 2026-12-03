import { useEffect, useRef } from 'react'
import {
  Ambulance, Camera, CircleHelp, Cross, Gauge, MapPinned, Maximize, Minimize,
  Pause, Play, RotateCcw, SkipForward, TrafficCone, TreePine, TriangleAlert, UserRound, ZoomIn, ZoomOut,
} from 'lucide-react'
import Panel from '../components/command/Panel.jsx'
import CityPreview from './CityPreview.jsx'

const legendItems = [
  { label: 'Hospital', icon: Cross, tone: 'critical' },
  { label: 'Victim', icon: UserRound, tone: 'blue', future: true },
  { label: 'Rescue team', icon: Ambulance, tone: 'cyan', future: true },
  { label: 'Disaster zone', icon: TriangleAlert, tone: 'critical', future: true },
  { label: 'Blocked road', icon: TrafficCone, tone: 'amber', future: true },
  { label: 'Park', icon: TreePine, tone: 'positive' },
]

const reservedControls = [
  { label: 'Start simulation', icon: Play },
  { label: 'Pause simulation', icon: Pause },
  { label: 'Resume simulation', icon: SkipForward },
  { label: 'Reset simulation', icon: RotateCcw },
  { label: 'Simulation speed', icon: Gauge, text: '1×' },
  { label: 'Zoom in', icon: ZoomIn },
  { label: 'Zoom out', icon: ZoomOut },
  { label: 'Reset camera', icon: Camera },
]

function MapLegend() {
  return (
    <div className="map-legend" aria-label="Map legend">
      <strong>Map legend</strong>
      <ul>
        {legendItems.map(({ label, icon: Icon, tone, future }) => (
          <li key={label} data-tone={tone}>
            <Icon size={17} aria-hidden="true" />
            <span>{label}{future && <small>Future</small>}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SimulationToolbar({ fullscreen, onFullscreen }) {
  const button = useRef(null)
  const fullscreenLabel = fullscreen ? 'Exit fullscreen simulation' : 'Fullscreen simulation'

  useEffect(() => {
    if (fullscreen) button.current.focus()
  }, [fullscreen])

  return (
    <div className="simulation-toolbar" role="group" aria-label="Simulation controls">
      {reservedControls.map(({ label, icon: Icon, text }) => (
        <span className="reserved-control" key={label} title={`${label} · available in a future module`}>
          <button className="icon-button" type="button" aria-label={label} disabled>
            <Icon size={17} aria-hidden="true" />{text}
          </button>
        </span>
      ))}
      <button className="icon-button viewport-fullscreen" type="button" ref={button}
        aria-label={fullscreenLabel} title={fullscreenLabel} onClick={onFullscreen}>
        {fullscreen ? <Minimize size={17} aria-hidden="true" /> : <Maximize size={17} aria-hidden="true" />}
      </button>
    </div>
  )
}

export default function SimulationViewport({ live = false, fullscreen = false, onFullscreen }) {
  const previewLabel = <span className="preview-label"><CircleHelp size={14} aria-hidden="true" /> Static preview</span>

  return (
    <Panel
      title={live ? 'Simulation Viewport' : 'City Environment Preview'}
      icon={MapPinned}
      action={previewLabel}
      className="simulation-viewport"
    >
      {live && <SimulationToolbar fullscreen={fullscreen} onFullscreen={onFullscreen} />}
      <div className="city-frame">
        <CityPreview />
      </div>
      <MapLegend />
    </Panel>
  )
}
