import { Droplets, Flame, Mountain, Pin, Settings2, TrafficCone } from 'lucide-react'
import { Link, useNavigate, useOutletContext } from 'react-router'
import { PageHeader } from '../components/command/DashboardPanels.jsx'
import Panel from '../components/command/Panel.jsx'
import { useState } from 'react'

const types = [
  { value: 'earthquake', name: 'Earthquake', icon: Mountain },
  { value: 'flood', name: 'Flood', icon: Droplets },
  { value: 'fire', name: 'Fire', icon: Flame },
]

const defaults = { disaster: 'earthquake', intensity: 'medium', victim_count: 12,
  blocked_road_count: 8, vehicle_count: 5, seed: '' }

const counts = [
  ['victim_count', 'Number of victims', 1, 30],
  ['blocked_road_count', 'Number of blocked roads', 0, 20],
  ['vehicle_count', 'Available rescue vehicles', 1, 5],
]

function NumberField({ name, label, min, max, value, onChange, optional }) {
  return (
    <label className="form-field">
      <span>{label}</span>
      <input type="number" name={name} min={min} max={max} step={1} required={!optional}
        value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}

export default function DisasterControlPage() {
  const { city, simulation, execution } = useOutletContext()
  const navigate = useNavigate()
  const [config, setConfig] = useState(defaults)
  const [capacity, setCapacity] = useState({})
  const hospitals = city.data?.hospitals ?? []

  function randomize() {
    const random = (min, max) => min + Math.floor(Math.random() * (max - min + 1))
    setConfig({
      disaster: types[random(0, 2)].value, intensity: ['low', 'medium', 'high'][random(0, 2)],
      victim_count: random(1, 30), blocked_road_count: random(0, 20), vehicle_count: random(1, 5),
      seed: String(crypto.getRandomValues(new Uint32Array(1))[0]),
    })
    setCapacity(Object.fromEntries(hospitals.map((site) => [site.id, random(0, site.total_capacity)])))
  }

  async function submit(event) {
    event.preventDefault()
    if (simulation.scenario && !window.confirm('Replace the active disaster and its manual edits?')) return
    const result = await simulation.generate({
      ...config,
      seed: config.seed === '' ? null : Number(config.seed),
      hospital_capacity: Object.fromEntries(hospitals.map((site) =>
        [site.id, Number(capacity[site.id] ?? site.available_capacity)])),
    })
    if (result) navigate('/simulation')
  }

  return (
    <div className="command-page control-page">
      <PageHeader title="Disaster Control">Configure a disaster scenario.</PageHeader>
      {simulation.error && (
        <div className="scenario-message" role="alert">
          {simulation.error}
          <button className="command-button" type="button" onClick={simulation.retry} disabled={simulation.busy}>Retry scenario status</button>
        </div>
      )}
      <form onSubmit={submit} className="feature-grid">
        <Panel title="Scenario Configuration" icon={Settings2}>
          <fieldset className="scenario-fields" disabled={simulation.busy || execution.locked}>
            <legend>Disaster type</legend>
            <div className="disaster-options">
              {types.map(({ value, name, icon: Icon }) => (
                <label key={value}>
                  <input type="radio" name="type" value={value} checked={config.disaster === value}
                    onChange={() => setConfig({ ...config, disaster: value })} />
                  <Icon size={21} aria-hidden="true" /><span>{name}</span>
                </label>
              ))}
            </div>
            <div className="form-grid">
              <label className="form-field">
                <span>Disaster intensity</span>
                <select value={config.intensity} onChange={(event) => setConfig({ ...config, intensity: event.target.value })}>
                  <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
                </select>
              </label>
              {counts.map(([name, label, min, max]) => (
                <NumberField key={name} name={name} label={label} min={min} max={max} value={config[name]}
                  onChange={(value) => setConfig({ ...config, [name]: value })} />
              ))}
              <NumberField name="seed" label="Random seed (optional)" min={0} max={4294967295} value={config.seed}
                onChange={(seed) => setConfig({ ...config, seed })} optional />
            </div>
            <fieldset className="scenario-capacities">
              <legend>Available hospital beds</legend>
              <div className="form-grid">
                {hospitals.map((site) => (
                  <NumberField key={site.id} name={site.id} label={`${site.name} (max ${site.total_capacity})`}
                    min={0} max={site.total_capacity} value={capacity[site.id] ?? site.available_capacity}
                    onChange={(value) => setCapacity({ ...capacity, [site.id]: value })} />
                ))}
              </div>
            </fieldset>
            <div className="form-actions">
              <button className="command-button" type="submit" disabled={!city.data || !simulation.ready}>
                {simulation.busy ? 'Working…' : 'Generate Disaster'}
              </button>
              <button className="command-button" type="button" onClick={randomize}>Randomize Configuration</button>
            </div>
          </fieldset>
        </Panel>
        <Panel title="Environment Controls" icon={Pin}>
          <div className="manual-tools">
            <Link className="command-button" to="/simulation">View Live Simulation</Link>
            {simulation.scenario && <>
              <Link className="command-button" to="/simulation" state={{ edit: 'block' }}>
                <TrafficCone size={17} aria-hidden="true" /> Block a road
              </Link>
              {!execution.locked && <Link className="command-button" to="/simulation" state={{ edit: 'victim' }}>
                <Pin size={17} aria-hidden="true" /> Place a victim
              </Link>}
            </>}
            <button className="command-button" type="button" disabled={!simulation.ready || !simulation.scenario || simulation.busy || execution.locked}
              onClick={() => { if (window.confirm('Reset Rescue City and remove the active disaster?')) simulation.reset() }}>
              Reset Environment
            </button>
            {execution.locked && <p className="panel-note">Reset rescue execution in Live Simulation before editing victims or replacing the disaster.</p>}
          </div>
        </Panel>
      </form>
    </div>
  )
}
