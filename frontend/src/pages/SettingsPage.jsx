import { Settings2, Server } from 'lucide-react'
import { useOutletContext } from 'react-router'
import { PageHeader } from '../components/command/DashboardPanels.jsx'
import Panel from '../components/command/Panel.jsx'
import { BackendStatus } from '../components/command/StatusIndicator.jsx'
import { MODULE, VERSION } from '../content/commandCenter.js'

export default function SettingsPage() {
  const { connection, interfaceSettings } = useOutletContext()
  const { preferences, setPreference, resetPreferences } = interfaceSettings

  return (
    <div className="command-page">
      <PageHeader title="Settings">Customize the command center and check connectivity.</PageHeader>
      <div className="feature-grid settings-grid">
        <Panel title="Interface Preferences" icon={Settings2}>
          <div className="preferences-list">
            <label className="preference-row">
              <span><strong>Collapse sidebar</strong><small>Show an icon rail on desktop.</small></span>
              <input type="checkbox" className="preference-switch" checked={preferences.collapsed}
                onChange={(event) => setPreference('collapsed', event.target.checked)} />
            </label>
            <label className="preference-row">
              <span><strong>Reduced motion</strong><small>Limit interface transitions and map animation.</small></span>
              <input type="checkbox" className="preference-switch" checked={preferences.reducedMotion}
                onChange={(event) => setPreference('reducedMotion', event.target.checked)} />
            </label>
            <label className="preference-row">
              <span><strong>Interface density</strong><small>Adjust the spacing of controls and panels.</small></span>
              <select value={preferences.density} onChange={(event) => setPreference('density', event.target.value)}>
                <option value="comfortable">Comfortable</option>
                <option value="compact">Compact</option>
              </select>
            </label>
            <button className="command-button" type="button" onClick={resetPreferences}>Reset interface preferences</button>
          </div>
        </Panel>
        <Panel title="System Information" icon={Server}>
          <dl className="system-details">
            <div><dt>Application version</dt><dd>v{VERSION}</dd></div>
            <div><dt>Development module</dt><dd>{MODULE}</dd></div>
            <div><dt>Backend status</dt><dd><BackendStatus connection={connection} retry compact /></dd></div>
            <div><dt>Backend version</dt><dd>{connection.data ? `v${connection.data.version}` : 'Unavailable'}</dd></div>
          </dl>
        </Panel>
      </div>
    </div>
  )
}
