import { useEffect, useState } from 'react'
import { Activity, Play, StepForward } from 'lucide-react'
import { Link, useLocation, useOutletContext } from 'react-router'
import AllocationWorkspace from '../components/allocation/AllocationWorkspace.jsx'
import { PageHeader } from '../components/command/DashboardPanels.jsx'
import Panel from '../components/command/Panel.jsx'
import { InferenceTrace, KnowledgeBase, WorkingMemory } from '../components/reasoning/EvidenceExplorers.jsx'
import { ReasoningOverview, ResourceEligibility, VictimQueue } from '../components/reasoning/ReasoningTables.jsx'
import SemanticExplorer from '../components/reasoning/SemanticExplorer.jsx'
import { RouteAnalytics } from '../components/routing/RoutePlanning.jsx'
import { AgentAnalytics } from '../components/execution/AgentPanels.jsx'
import WorkflowNotice from '../components/command/WorkflowNotice.jsx'
import { requestReasoning } from '../services/api.js'

const allocationTab = 'CSP & Allocation'
const routeTab = 'Route Optimization'
const agentsTab = 'Intelligent Agents'
const tabs = ['Overview', 'Knowledge Base', 'Working Memory', 'Inference Trace', 'Semantic Network', allocationTab, routeTab, agentsTab]

export default function AnalyticsPage() {
  const { reasoning, simulation, connection, allocation, routing, execution } = useOutletContext()
  const { allocationSection, routeOptimization, agentAnalytics } = useLocation().state ?? {}
  const { result, pending, error, canRun, run } = reasoning
  const [tab, setTab] = useState(agentAnalytics ? agentsTab : routeOptimization ? routeTab : allocationSection ? allocationTab : 'Overview')
  const reasoningTab = ![allocationTab, routeTab, agentsTab].includes(tab)
  const [mode, setMode] = useState('history')
  const [rules, setRules] = useState(null)
  const [rulesError, setRulesError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const id = simulation.scenario?.id

  useEffect(() => {
    const controller = new AbortController()
    requestReasoning('rules', controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setRules(items)
          setRulesError('')
        }
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setRulesError(failure.message || 'Could not load the knowledge base.')
      })
    return () => controller.abort()
  }, [attempt])

  async function replay() {
    const computed = result ?? await run()
    if (computed) {
      setMode('replay')
      setTab('Inference Trace')
    }
  }

  const complete = result?.status === 'complete'
  const observations = result?.observed ?? reasoning.observed
  const message = pending ? 'Matching rules to scenario facts…'
    : connection.status === 'offline' ? 'Backend offline. Reconnect to run inference.'
    : !simulation.ready ? 'Waiting for confirmed scenario state.'
    : !id ? 'Generate a scenario to start reasoning.'
    : result?.status === 'limit_reached' ? 'The pass limit was reached. The available trace is partial.'
    : complete ? `Fixed point reached · Scenario revision ${result.revision}`
    : `Scenario revision ${simulation.revision} requires inference.`

  return (
    <div className="command-page reasoning-page">
      <div className="reason-header">
        <PageHeader title="AI Analytics">Explainable priorities and resource eligibility for the current scenario.</PageHeader>
        {reasoningTab && <div className="reason-run-actions">
          <button className="command-button reason-run" type="button" disabled={!canRun} onClick={async () => {
            if (await run()) setTab('Overview')
          }}><Play size={16} /> Run Inference</button>
          <button className="command-button" type="button" disabled={!result && !canRun}
            onClick={replay}><StepForward size={16} /> Step-by-Step Reasoning</button>
        </div>}
      </div>
      <WorkflowNotice />
      {reasoningTab && <p role="status" className="reason-status" data-complete={complete}><Activity size={15} />{message}
        {simulation.ready && !id && <Link to="/disaster-control">Open Disaster Control</Link>}
      </p>}
      {error && reasoningTab && <p role="alert" className="reason-status reason-error">{error}</p>}
      <div className="reason-tabs" role="group" aria-label="Analytics sections">
        {tabs.map((name) => <button type="button" key={name} className="command-button" aria-pressed={tab === name}
          onClick={() => setTab(name)}>{name}</button>)}
      </div>
      {tab === 'Overview' && (
        <div className="reason-stack">
          <Panel title="Reasoning Overview" icon={Activity}>
            <ReasoningOverview result={result} ruleCount={rules?.length} />
          </Panel>
          {complete && <>
            <VictimQueue key={result.revision} result={result} />
            <ResourceEligibility result={result} />
            <p className="reason-footnote">Priority is a simplified educational policy for simulated incidents.</p>
          </>}
        </div>
      )}
      {tab === 'Knowledge Base' && <KnowledgeBase rules={rules} trace={result?.trace} error={rulesError}
        retry={() => { setRulesError(''); setAttempt((previous) => previous + 1) }} />}
      {tab === 'Working Memory' && observations && <WorkingMemory key={simulation.revision}
        observed={observations} inferred={result?.inferred ?? []} />}
      {tab === 'Inference Trace' && result && <InferenceTrace key={result.revision} result={result} mode={mode} setMode={setMode} />}
      {tab === 'Semantic Network' && result && <SemanticExplorer key={result.revision} network={result.network} />}
      {tab === allocationTab && <AllocationWorkspace allocation={allocation} initialSection={allocationSection} />}
      {tab === routeTab && <RouteAnalytics routing={routing} />}
      {tab === agentsTab && <AgentAnalytics execution={execution.state} />}
      {!result && reasoningTab && tab !== 'Overview' && tab !== 'Knowledge Base' && (tab !== 'Working Memory' || !observations) && (
        <Panel title={tab}><p className="reason-empty">Run inference to inspect this scenario.</p></Panel>
      )}
    </div>
  )
}
