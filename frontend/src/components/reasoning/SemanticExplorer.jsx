import { useEffect, useMemo, useRef, useState } from 'react'
import { GitFork, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react'
import Panel from '../command/Panel.jsx'
import { formatRelation } from './presentation.js'

const canvasWidth = 1000
const canvasHeight = 420
const focusPoint = { x: 500, y: 210 }
const pageSize = 8
const neutralView = { x: 0, y: 0, scale: 1 }

function pointAt(index, total) {
  const side = index < Math.ceil(total / 2) ? 0 : 1
  const rows = side === 0 ? Math.ceil(total / 2) : Math.floor(total / 2)
  const row = side === 0 ? index : index - Math.ceil(total / 2)
  return { x: side ? 820 : 180, y: (row + 1) * canvasHeight / (rows + 1) }
}

function Coordinates({ entities, focused, neighbors, focus }) {
  const canvas = useRef(null)
  useEffect(() => {
    const context = canvas.current.getContext('2d')
    context.clearRect(0, 0, canvasWidth, canvasHeight)
    context.strokeStyle = '#40849a'
    context.fillStyle = '#69c3d4'
    context.lineWidth = 1.8
    neighbors.forEach((edge, index) => {
      const point = pointAt(index, neighbors.length)
      const inbound = edge.source !== focused.id
      const start = inbound ? point : focusPoint
      const end = inbound ? focusPoint : point
      context.beginPath()
      context.moveTo(start.x, start.y)
      context.lineTo(end.x, end.y)
      context.stroke()
      const dx = end.x - start.x
      const dy = end.y - start.y
      const angle = Math.atan2(dy, dx)
      const x = start.x + dx * 0.65
      const y = start.y + dy * 0.65
      context.beginPath()
      context.moveTo(x, y)
      context.lineTo(x - 13 * Math.cos(angle - 0.43), y - 13 * Math.sin(angle - 0.43))
      context.lineTo(x - 13 * Math.cos(angle + 0.43), y - 13 * Math.sin(angle + 0.43))
      context.closePath()
      context.fill()
    })
  }, [focused, neighbors])
  const at = ({ x, y }) => ({ left: `${x / canvasWidth * 100}%`, top: `${y / canvasHeight * 100}%` })

  return (
    <>
      <canvas ref={canvas} width={canvasWidth} height={canvasHeight} aria-hidden="true" />
      <div className="semantic-node semantic-focus" style={at(focusPoint)}>
        <strong>{focused.label}</strong><small>{focused.kind}</small>
      </div>
      {neighbors.map((edge, index) => {
        const other = entities.get(edge.source === focused.id ? edge.target : edge.source)
        return <button key={`${edge.source}-${edge.relation}-${edge.target}`} type="button"
          className="semantic-node" style={at(pointAt(index, neighbors.length))} onClick={() => focus(other.id)}
          title={`${formatRelation(edge.relation)} · ${other.label}`}>
          <strong>{other.label}</strong><small>{formatRelation(edge.relation)}</small>
        </button>
      })}
    </>
  )
}

export default function SemanticExplorer({ network }) {
  const initial = network.nodes.find((node) => node.kind === 'Victim') ?? network.nodes[0]
  const [id, setId] = useState(initial.id)
  const [page, setPage] = useState(0)
  const [view, setView] = useState(neutralView)
  const drag = useRef(null)
  const entities = useMemo(() => new Map(network.nodes.map((node) => [node.id, node])), [network])
  const focused = entities.get(id)
  const edges = useMemo(() => network.edges.filter(({ source, target }) => source === id || target === id), [network, id])
  const neighbors = useMemo(() => edges.slice(page * pageSize, (page + 1) * pageSize), [edges, page])
  const kinds = [...new Set(network.nodes.map(({ kind }) => kind))].filter((kind) => kind !== 'Class' && kind !== 'Value')
  const zoom = (step) => setView((previous) => ({ ...previous, scale: Math.max(0.65, Math.min(2.6, previous.scale + step)) }))
  const pan = (x, y) => setView((previous) => ({ ...previous, x: previous.x + x, y: previous.y + y }))

  function focus(next) {
    setId(next)
    setPage(0)
    setView(neutralView)
  }

  return (
    <Panel title="Semantic Network" icon={GitFork}>
      <div className="reason-controls semantic-toolbar">
        <label>Focus entity <select value={id} onChange={(event) => focus(event.target.value)}>
          {!kinds.includes(focused.kind) && <option value={id}>{focused.label}</option>}
          {kinds.map((kind) => <optgroup key={kind} label={kind}>
            {network.nodes.filter((node) => node.kind === kind).map((node) => <option value={node.id} key={node.id}>{node.label}</option>)}
          </optgroup>)}
        </select></label>
        <div className="reason-switch" role="group" aria-label="Semantic network camera">
          <button type="button" className="icon-button" onClick={() => zoom(-0.2)} aria-label="Zoom out semantic network"><ZoomOut size={16} /></button>
          <span>{Math.round(view.scale * 100)}%</span>
          <button type="button" className="icon-button" onClick={() => zoom(0.2)} aria-label="Zoom in semantic network"><ZoomIn size={16} /></button>
          <button type="button" className="icon-button" onClick={() => setView(neutralView)} aria-label="Reset semantic network view"><RotateCcw size={16} /></button>
        </div>
      </div>
      <div className="semantic-layout">
        <div className="semantic-map" role="group" aria-label="Relationship graph. Drag the background or use the arrow keys to pan."
          tabIndex={0} onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return
            const movement = { ArrowLeft: [-22, 0], ArrowRight: [22, 0], ArrowUp: [0, -22], ArrowDown: [0, 22] }[event.key]
            if (movement) { event.preventDefault(); pan(...movement) }
          }}
          onPointerDown={(event) => {
            if (event.button !== 0 || event.target.closest('button')) return
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={(event) => {
            const previous = drag.current
            if (previous?.id !== event.pointerId) return
            pan(event.clientX - previous.x, event.clientY - previous.y)
            drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
          }}
          onLostPointerCapture={() => { drag.current = null }}>
          <div className="semantic-plane" style={{ transform: `translate(${view.x}px,${view.y}px) scale(${view.scale})` }}>
            <Coordinates entities={entities} focused={focused} neighbors={neighbors} focus={focus} />
          </div>
        </div>
        <div className="semantic-inspector">
          <h3>{focused.label}</h3><p>{focused.kind} · {edges.length} relationships</p>
          <ul>{neighbors.map(({ source, relation, target }) => (
            <li key={`${source}-${relation}-${target}`}><span>{entities.get(source).label}</span>
              <strong>{formatRelation(relation)} →</strong><span>{entities.get(target).label}</span>
            </li>
          ))}</ul>
          {edges.length > pageSize && <div className="reason-controls">
            <button type="button" className="command-button" onClick={() => setPage(page - 1)} disabled={!page}>Previous</button>
            <button type="button" className="command-button" onClick={() => setPage(page + 1)}
              disabled={(page + 1) * pageSize >= edges.length}>Next</button>
          </div>}
        </div>
      </div>
    </Panel>
  )
}
