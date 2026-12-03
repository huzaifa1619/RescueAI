import { useState } from 'react'
import { Droplets, Flame, Mountain, Pin, Settings2, TrafficCone } from 'lucide-react'
import { PageHeader } from '../components/command/DashboardPanels.jsx'
import Panel from '../components/command/Panel.jsx'

const disasterTypes = [
  { name: 'Earthquake', icon: Mountain },
  { name: 'Flood', icon: Droplets },
  { name: 'Fire', icon: Flame },
]

const scenarioFields = [
  { label: 'Number of victims', name: 'victims' },
  { label: 'Number of blocked roads', name: 'roads' },
  { label: 'Number of rescue teams', name: 'teams' },
  { label: 'Hospital capacity', name: 'capacity' },
]

export default function DisasterControlPage() {
  const [intensity, setIntensity] = useState(50)

  return (
    <div className="command-page control-page">
      <PageHeader title="Disaster Control">Configure a disaster scenario.</PageHeader>
      <form onSubmit={(event) => event.preventDefault()} className="feature-grid">
        <Panel title="Scenario Configuration" icon={Settings2}>
          <fieldset className="scenario-fields">
            <legend>Disaster type</legend>
            <div className="disaster-options">
              {disasterTypes.map(({ name, icon: Icon }, index) => (
                <label key={name}>
                  <input type="radio" name="type" value={name.toLowerCase()} defaultChecked={index === 0} />
                  <Icon size={21} aria-hidden="true" />
                  <span>{name}</span>
                </label>
              ))}
            </div>
            <label className="range-field">
              <span>Disaster intensity <output>{intensity}%</output></span>
              <input type="range" name="intensity" min={0} max={100} value={intensity}
                onChange={(event) => setIntensity(event.target.valueAsNumber)} />
            </label>
            <div className="form-grid">
              {scenarioFields.map(({ label, name }) => (
                <label className="form-field" key={name}>
                  <span>{label}</span>
                  <input type="number" name={name} min={0} step={1} required defaultValue={0} />
                </label>
              ))}
            </div>
            <div className="form-actions">
              <button className="command-button" type="submit" disabled>Generate scenario</button>
              <p>Scenario generation is reserved for Module 03.</p>
            </div>
          </fieldset>
        </Panel>
        <Panel title="Manual Placement" icon={Pin}>
          <div className="manual-tools">
            <button className="command-button" type="button" disabled><TrafficCone size={17} aria-hidden="true" /> Block a road</button>
            <button className="command-button" type="button" disabled><Pin size={17} aria-hidden="true" /> Place a victim</button>
          </div>
        </Panel>
      </form>
    </div>
  )
}
