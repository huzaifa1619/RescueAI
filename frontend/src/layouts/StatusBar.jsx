import { Info } from 'lucide-react'
import { BackendStatus, SimulationStatus } from '../components/command/StatusIndicator.jsx'
import { MODULE, VERSION } from '../content/commandCenter.js'

export default function StatusBar({ connection, active, execution }) {
  return (
    <footer className="command-statusbar">
      <span><Info size={15} aria-hidden="true" /> RescueAI v{VERSION}</span>
      <span><strong>Module {MODULE}</strong><span className="statusbar-module-title">Intelligent Rescue Agents</span></span>
      <span className="statusbar-end"><BackendStatus connection={connection} /><SimulationStatus active={active} execution={execution} /></span>
    </footer>
  )
}
