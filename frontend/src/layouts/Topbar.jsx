import { useEffect, useState } from 'react'
import { CalendarDays, Maximize, Menu, Settings, ShieldPlus } from 'lucide-react'
import { Link } from 'react-router'
import { BackendStatus, SimulationStatus } from '../components/command/StatusIndicator.jsx'

function LocalClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(interval)
  }, [])

  return (
    <time className="command-clock" dateTime={now.toISOString()}>
      <CalendarDays size={22} aria-hidden="true" />
      <span>
        <span>{now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
        <strong>{now.toLocaleTimeString()}</strong>
      </span>
    </time>
  )
}

export default function Topbar({ connection, onFullscreen, drawerOpen, onOpenDrawer, active, execution, routeReady }) {
  return (
    <header className="command-topbar">
      <button
        className="icon-button mobile-menu-button"
        type="button"
        aria-label="Open navigation"
        aria-controls="mobile-navigation"
        aria-expanded={drawerOpen}
        onClick={onOpenDrawer}
      >
        <Menu size={21} aria-hidden="true" />
      </button>
      <Link className="command-brand" to="/">
        <ShieldPlus size={34} strokeWidth={1.65} aria-hidden="true" />
        <span>Rescue<b>AI</b></span>
      </Link>
      <div className="command-title">
        <strong>Emergency Operations Command Center</strong>
        <span>Intelligent Disaster Response &amp; Rescue Optimization</span>
      </div>
      <div className="topbar-actions">
        <BackendStatus connection={connection} retry />
        <SimulationStatus active={active} execution={execution} routeReady={routeReady} />
        <LocalClock />
        <button className="icon-button" type="button" aria-label="Fullscreen simulation" title="Fullscreen simulation" onClick={onFullscreen}>
          <Maximize size={19} aria-hidden="true" />
        </button>
        <Link className="icon-button" to="/settings" aria-label="Settings shortcut" title="Settings">
          <Settings size={20} aria-hidden="true" />
        </Link>
      </div>
    </header>
  )
}
