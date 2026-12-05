import { ChartNoAxesColumnIncreasing } from 'lucide-react'
import Panel from '../command/Panel.jsx'
import { formatDuration, metricLabels, priorityLevels, searchNames, solverNames } from './presentation.js'

export default function AllocationComparison({ comparison }) {
  if (!comparison?.runs.length) return <p className="allocation-empty">Run Compare Solvers on an active scenario to see measured results.</p>
  const { runs } = comparison
  const metrics = [
    ['Search status', (run) => searchNames[run.status]],
    ['Elapsed time', (run) => formatDuration(run.duration_ms ?? run.metrics.duration_ms)],
    ...Object.entries(metricLabels).map(([key, label]) => [label, (run) => run.metrics[key]]),
    ['Assigned victims', (run) => run.assigned_count],
    ['Unassigned victims', (run) => run.unassigned_count],
    ...priorityLevels.map((level, index) => [`Assigned ${level}`, (run) => run.objective[index]]),
    ['Objective (P1, P2, P3, P4)', (run) => run.objective.join(' / ')],
  ]
  const maximum = Math.max(1, ...runs.map((run) => run.metrics.nodes_visited))
  return (
    <Panel title="Solver Comparison" icon={ChartNoAxesColumnIncreasing} className="allocation-panel">
      <p className="allocation-note">All modes used scenario revision {comparison.revision}, the same constraints, objective, and search limits. Performance varies by problem.</p>
      <div className="allocation-chart" aria-label="Search nodes visited by solver">
        <h3>Nodes visited</h3>
        {runs.map((run) => <div className="allocation-chart-row" key={run.mode}>
          <span>{solverNames[run.mode]}</span>
          <progress className="allocation-capacity" max={maximum} value={run.metrics.nodes_visited}
            aria-label={`Nodes visited by ${solverNames[run.mode]}`} />
          <strong>{run.metrics.nodes_visited}</strong>
        </div>)}
      </div>
      <div className="allocation-table-wrap" tabIndex={0} role="region" aria-label="Solver comparison measurements">
        <table className="allocation-table allocation-comparison-table">
          <thead><tr><th scope="col">Measurement</th>{runs.map((run) =>
            <th scope="col" key={run.mode}>{solverNames[run.mode]}</th>)}</tr></thead>
          <tbody>{metrics.map(([label, value]) => <tr key={label}>
            <th scope="row">{label}</th>{runs.map((run) => <td key={run.mode}>{value(run)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </Panel>
  )
}
