import { BarChart3, ChartNoAxesCombined, Route, Timer } from 'lucide-react'
import { EmptyState, PageHeader } from '../components/command/DashboardPanels.jsx'
import Panel from '../components/command/Panel.jsx'

const algorithms = ['BFS', 'UCS', 'A*']
const operationalMetrics = ['Rescue efficiency', 'Resource utilization']

export default function AnalyticsPage() {
  return (
    <div className="command-page">
      <PageHeader title="AI Analytics">Review route search and rescue performance when results are available.</PageHeader>
      <div className="analytics-grid">
        {algorithms.map((algorithm) => (
          <Panel key={algorithm} title={`${algorithm} performance`} icon={Route}>
            <div className="chart-placeholder">
              <EmptyState icon={BarChart3} title="No search results">
                Results will show nodes explored, execution time, and route cost.
              </EmptyState>
            </div>
            <dl className="metric-list">
              {['Nodes explored', 'Execution time', 'Route cost'].map((metric) => (
                <div key={metric}><dt>{metric}</dt><dd aria-label="Unavailable">—</dd></div>
              ))}
            </dl>
          </Panel>
        ))}
        {operationalMetrics.map((metric) => (
          <Panel key={metric} title={metric} icon={metric === operationalMetrics[0] ? Timer : ChartNoAxesCombined}>
            <div className="chart-placeholder">
              <EmptyState icon={ChartNoAxesCombined} title="No mission data">
                Metrics will appear when simulation events are recorded.
              </EmptyState>
            </div>
          </Panel>
        ))}
      </div>
    </div>
  )
}
