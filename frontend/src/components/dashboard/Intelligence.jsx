import { ChartNoAxesColumnIncreasing, Cpu } from 'lucide-react'
import Panel from '../command/Panel.jsx'
import { searchNames, solverNames } from '../allocation/presentation.js'
import { Empty, LinkButton, Stats } from './Operations.jsx'

const algorithmNames = { bfs: 'BFS', ucs: 'UCS', astar: 'A*' }
const algorithmColors = { bfs: '#82b5fe', ucs: '#ffc27a', astar: '#61dce6' }
const resultNames = { current: 'Current', historical: 'Historical', invalidated: 'Invalidated' }
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 })
const milliseconds = new Intl.NumberFormat(undefined, { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const time = (value) => `${milliseconds.format(value)} ms`

function ResultLabel({ result }) {
  const phase = result.phase === 'used' ? 'Used for execution'
    : result.phase ? result.phase[0].toUpperCase() + result.phase.slice(1) : ''
  return <p className="dashboard-result" data-freshness={result.freshness}>
    <strong>{resultNames[result.freshness]}</strong>{phase && ` · ${phase}`} · Revision {result.revision}
  </p>
}

function Measurement({ title, result, note, entries, state }) {
  return <article className="dashboard-measurement">
    <h3>{title}</h3>
    {result && <ResultLabel result={result} />}
    {note && <Empty>{note}</Empty>}
    {entries && <Stats entries={entries} />}
    <LinkButton to="/ai-analytics" state={state}>Details<span className="sr-only"> for {title}</span></LinkButton>
  </article>
}

export function Intelligence({ data }) {
  const { inference, allocation, routing, rescue } = data
  const ready = routing?.freshness === 'current' && routing.phase === 'accepted'
  return <Panel title="AI Performance" icon={Cpu} className="dashboard-panel">
    <div className="dashboard-measurements">
      <Measurement title="Knowledge-Based Reasoning" result={inference}
        note={!inference ? 'No inference run for this incident.' : inference.status === 'limit_reached' ? 'Pass limit reached.' : null}
        entries={inference ? [
          ['Rules', data.rules], ['Fired instances', inference.fired],
          ['Passes', inference.passes], ['Execution', time(inference.duration_ms)],
        ] : [['Rules', data.rules]]} />
      <Measurement title="CSP Resource Allocation" result={allocation}
        state={{ allocationSection: 'CSP Overview' }}
        note={allocation ? searchNames[allocation.status] : 'No allocation recorded for this incident.'}
        entries={allocation && [
          ['Solver', solverNames[allocation.mode]], ['Assigned', allocation.assigned], ['Unassigned', allocation.unassigned],
          ['Constraints passed', `${allocation.constraints_passed} / ${allocation.constraints_total}`],
          ['Execution', time(allocation.duration_ms)],
        ]} />
      <Measurement title="Intelligent Route Optimization" result={routing}
        state={{ routeOptimization: true }}
        note={routing ? 'Expansions include pickup-order planning.' : 'No route search recorded for this incident.'}
        entries={routing && [
          ['Algorithm', algorithmNames[routing.algorithm]], ['Successful routes', routing.routes],
          ['Route cost', number.format(routing.cost)], ['Planning expansions', routing.expanded],
          ['Search time', time(routing.duration_ms)],
        ]} />
      <Measurement title="Intelligent Rescue Agents" state={{ agentAnalytics: true }}
        note={rescue.wave ? 'Actual execution · This incident' : ready ? 'Accepted routes ready for dispatch.' : 'Execution awaits accepted routes.'}
        entries={[
          ['Active agents', rescue.active], ['Missions completed', rescue.cumulative_completed],
          ['Blocked agents', rescue.blocked], ['Successful admissions', rescue.rescued],
        ]} />
    </div>
  </Panel>
}

const comparisonMetrics = [
  ['Route cost', 'cost', (value) => number.format(value)],
  ['Fixed-order expansions', 'expanded', (value) => number.format(value)],
  ['Search time', 'duration_ms', time],
]

export function AlgorithmComparison({ comparison }) {
  return <Panel title="Route Algorithm Comparison" icon={ChartNoAxesColumnIncreasing} className="dashboard-panel"
    action={<LinkButton to="/ai-analytics" state={{ routeOptimization: true }}>Route Optimization</LinkButton>}>
    {comparison ? <>
      <ResultLabel result={comparison} />
      <Empty>Same ordered stops and road snapshot for {comparison.missions} {comparison.missions === 1 ? 'ambulance' : 'ambulances'}.</Empty>
      <div className="comparison-charts">
        {comparisonMetrics.map(([label, metric, format]) => {
          const max = Math.max(1e-6, ...comparison.runs.map(({ metrics }) => metrics[metric]))
          return <figure key={metric}>
            <figcaption>{label}</figcaption>
            <ul className="dashboard-bars">
              {comparison.runs.map(({ algorithm, metrics }) => <li key={algorithm} style={{ '--bar-color': algorithmColors[algorithm] }}>
                <span>{algorithmNames[algorithm]}</span><strong>{format(metrics[metric])}</strong>
                <meter min={0} max={max} value={metrics[metric]} aria-label={`${algorithmNames[algorithm]} ${label}`} />
              </li>)}
            </ul>
          </figure>
        })}
      </div>
    </> : <Empty>Run Compare Algorithms in Route Optimization to record a comparable BFS, UCS, and A* run.</Empty>}
  </Panel>
}
