import { useState } from 'react'
import { BookOpen, Database, ListTree, Play, RotateCcw, StepForward } from 'lucide-react'
import Panel from '../command/Panel.jsx'
import { describeFact } from './presentation.js'

const pageSize = 24

function PageControls({ start, setStart, total }) {
  if (total <= pageSize) return null
  return (
    <div className="reason-controls reason-pagination">
      <button className="command-button" type="button" disabled={!start}
        onClick={() => setStart(start - pageSize)}>Previous</button>
      <span>{start + 1}–{Math.min(start + pageSize, total)} of {total}</span>
      <button className="command-button" type="button" disabled={start + pageSize >= total}
        onClick={() => setStart(start + pageSize)}>Next</button>
    </div>
  )
}

export function KnowledgeBase({ rules, trace, error, retry }) {
  const [category, setCategory] = useState('')
  const fired = new Set(trace?.map((step) => step.rule_id))
  const categories = [...new Set(rules?.map((rule) => rule.category))].sort()
  return (
    <Panel title="Knowledge Base Explorer" icon={BookOpen}>
      {error && <div role="alert" className="reason-controls">{error}
        <button className="command-button" type="button" onClick={retry}>Retry rules</button></div>}
      {!rules && !error && <p className="reason-empty">Loading rules…</p>}
      {rules && <>
        <div className="reason-controls">
          <label>Rule category <select value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All rule categories</option>
            {categories.map((item) => <option key={item}>{item}</option>)}
          </select></label>
        </div>
        <div className="reason-rule-grid">
          {rules.filter((rule) => !category || category === rule.category).map((rule) =>
            <article key={rule.id} className="reason-rule">
              <div className="reason-rule-heading"><span>{rule.id}</span><h3>{rule.name}</h3></div>
              <div className="reason-rule-tags"><span>{rule.category}</span><span data-fired={fired.has(rule.id)}>
                {trace ? (fired.has(rule.id) ? 'Fired' : 'Not fired') : 'Ready'}
              </span></div>
              <p><b>IF</b> <code>{rule.antecedents.map(describeFact).join(' ∧ ')}</code></p>
              <p><b>THEN</b> <code>{describeFact(rule.consequent)}</code></p>
              <small>{rule.explanation}</small>
            </article>)}
        </div>
      </>}
    </Panel>
  )
}

function Evidence({ step }) {
  return (
    <div className="reason-evidence">
      <p>{step.explanation}</p>
      <p><strong>Bindings</strong> {Object.entries(step.bindings).map(([variable, value]) => `${variable} = ${value}`).join(' · ') || 'None'}</p>
      <strong>Supporting facts</strong>
      <ul>{step.supporting_facts.map((entry, index) => <li key={index}><code>{describeFact(entry)}</code></li>)}</ul>
      <p><strong>{step.is_new ? 'Added' : 'Already known'}</strong> <code>{describeFact(step.conclusion)}</code></p>
    </div>
  )
}

export function WorkingMemory({ observed, inferred, replay = false }) {
  const [source, setSource] = useState('observed')
  const [query, setQuery] = useState('')
  const [start, setStart] = useState(0)
  const text = query.trim().toLowerCase()
  const facts = source === 'observed' ? observed : inferred
  const filtered = facts.filter((entry) => describeFact(entry.fact ?? entry).toLowerCase().includes(text))

  return (
    <Panel title={replay ? 'Working Memory at This Step' : 'Working Memory Explorer'} icon={Database}>
      <div className="reason-controls">
        <div className="reason-switch" role="group" aria-label="Fact source">
          {[['observed', 'Observed', observed.length], ['inferred', 'Inferred', inferred.length]].map(([id, label, count]) =>
            <button key={id} type="button" className="command-button" aria-pressed={source === id}
              onClick={() => { setSource(id); setStart(0) }}>{label} {count}</button>)}
        </div>
        <label>Find a fact <input type="search" value={query} onChange={(event) => {
          setQuery(event.target.value)
          setStart(0)
        }} /></label>
      </div>
      <ul className="reason-facts">
        {filtered.slice(start, start + pageSize).map((entry) => {
          const label = describeFact(entry.fact ?? entry)
          return <li key={label}>{entry.provenance ? <details>
            <summary><code>{label}</code><span>{[...new Set(entry.provenance.map((proof) => proof.rule_id))].join(', ')}</span></summary>
            {entry.provenance.map((proof, index) => <div key={index} className="reason-evidence">
              <strong>{proof.rule_id} · Pass {proof.pass_number}</strong>
              <ul>{proof.supporting_facts.map((item, itemIndex) => <li key={itemIndex}><code>{describeFact(item)}</code></li>)}</ul>
            </div>)}
          </details> : <code>{label}</code>}</li>
        })}
        {!filtered.length && <li>No facts match this view.</li>}
      </ul>
      <PageControls start={start} setStart={setStart} total={filtered.length} />
    </Panel>
  )
}

function Replay({ result, step, setStep }) {
  const current = result.trace[step - 1]
  const inferred = new Map()
  for (const activation of result.trace.slice(0, step)) {
    const key = JSON.stringify(activation.conclusion)
    if (activation.is_new) inferred.set(key, { fact: activation.conclusion, provenance: [] })
    inferred.get(key)?.provenance.push(activation)
  }
  return (
    <>
      <Panel title="Step-by-Step Forward Chaining" icon={StepForward}>
        <div className="reason-controls">
          <span>Trace replay · {step} of {result.trace.length} rule instances</span>
          <button type="button" className="command-button" disabled={step >= result.trace.length}
            onClick={() => setStep(step + 1)}><StepForward size={15} /> Next Step</button>
          <button type="button" className="command-button" disabled={step >= result.trace.length}
            onClick={() => setStep(result.trace.length)}><Play size={15} /> Run All</button>
          <button type="button" className="command-button" disabled={!step} onClick={() => setStep(0)}><RotateCcw size={15} /> Restart</button>
        </div>
        <progress className="reason-progress" aria-label="Inference replay progress" value={step} max={result.trace.length || 1} />
        {current ? <div className="reason-current-step">
          <h3>Pass {current.pass_number} · {current.rule_id} {current.rule_name}</h3>
          <Evidence step={current} />
        </div> : <p className="reason-empty">Working memory contains only the observed facts before the first rule fires.</p>}
      </Panel>
      <WorkingMemory key={step === 0 ? 'initial' : 'replay'} replay observed={result.observed}
        inferred={[...inferred.values()]} />
    </>
  )
}

export function InferenceTrace({ result, mode, setMode }) {
  const [step, setStep] = useState(0)
  const [rule, setRule] = useState('')
  const [victim, setVictim] = useState('')
  const [pass, setPass] = useState('')
  const [start, setStart] = useState(0)
  const filtered = result.trace.filter((entry) =>
    (!rule || entry.rule_id === rule) && (!pass || entry.pass_number === Number(pass)) &&
    (!victim || Object.values(entry.bindings).includes(victim)))

  function select(setter) {
    return (event) => { setter(event.target.value); setStart(0) }
  }

  return (
    <div className="reason-stack">
      <div className="reason-switch" role="group" aria-label="Trace mode">
        <button type="button" className="command-button" aria-pressed={mode === 'history'} onClick={() => setMode('history')}>Chronological Trace</button>
        <button type="button" className="command-button" aria-pressed={mode === 'replay'} onClick={() => setMode('replay')}>Step-by-Step Reasoning</button>
      </div>
      {mode === 'replay' ? <Replay result={result} step={step} setStep={setStep} /> : (
        <Panel title="Inference Trace" icon={ListTree}>
          <div className="reason-controls">
            <label>Rule <select value={rule} onChange={select(setRule)}><option value="">All rules</option>
              {[...new Set(result.trace.map((entry) => entry.rule_id))].sort().map((id) => <option key={id}>{id}</option>)}
            </select></label>
            <label>Victim <select value={victim} onChange={select(setVictim)}><option value="">All victims</option>
              {result.observed.filter((entry) => entry.predicate === 'is_a' && entry.arguments[1] === 'Victim')
                .map((entry) => <option key={entry.arguments[0]}>{entry.arguments[0]}</option>)}
            </select></label>
            <label>Pass <select value={pass} onChange={select(setPass)}><option value="">All passes</option>
              {Array.from({ length: result.passes }, (_, index) => <option key={index}>{index + 1}</option>)}
            </select></label>
          </div>
          <ol className="reason-facts">
            {filtered.slice(start, start + pageSize).map((item, index) => <li key={start + index}>
              <details><summary><strong>Pass {item.pass_number} · {item.rule_id} {item.rule_name}</strong>
                <code>{describeFact(item.conclusion)}</code></summary><Evidence step={item} /></details>
            </li>)}
            {!filtered.length && <li>No rule instances match these filters.</li>}
          </ol>
          <PageControls start={start} setStart={setStart} total={filtered.length} />
        </Panel>
      )}
    </div>
  )
}
