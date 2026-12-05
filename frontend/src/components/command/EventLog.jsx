import { useId, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpToLine, List, Maximize2, X } from 'lucide-react'
import Panel from './Panel.jsx'

const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
})

function EventEntries({ entries, category, followLatest, label }) {
  const list = useRef(null)
  const previous = useRef({ category, first: undefined, top: 0 })
  const first = entries[0]?.id

  useLayoutEffect(() => {
    const element = list.current
    if (!element?.clientHeight) return

    const saved = previous.current
    if (followLatest || saved.category !== category) {
      element.scrollTop = 0
    } else if (saved.first !== undefined && saved.first !== first) {
      // When following is off, keep the same row in view as newer rows arrive above it.
      const anchor = Array.from(element.children).find((row) => row.dataset.eventId === String(saved.first))
      if (anchor) {
        const addedHeight = anchor.getBoundingClientRect().top - element.firstElementChild.getBoundingClientRect().top
        element.scrollTop = saved.top + addedHeight
      }
    }
    previous.current = { category, first, top: element.scrollTop }
  }, [category, first, followLatest])

  return (
    <ul ref={list} className="decision-log event-scrollbar" aria-label={label} role="log" aria-live="polite"
      tabIndex={0} onScroll={(event) => { previous.current.top = event.currentTarget.scrollTop }}>
      {entries.map(({ id, time, category: source, severity, message }) => (
        <li key={id} data-event-id={id} data-severity={severity}>
          <div className="event-meta">
            <span className="event-dot" aria-hidden="true" />
            <time dateTime={time.toISOString()} title={time.toLocaleString()}>{timeFormat.format(time)}</time>
            <span className="event-category" aria-label={severity ? `${source}, ${severity}` : undefined}>{source}</span>
          </div>
          <p className="event-message">{message}</p>
        </li>
      ))}
      {!entries.length && <li className="event-empty">{category ? `No ${category} events.` : 'No events recorded.'}</li>}
    </ul>
  )
}

export default function EventLog({ events, options, setOptions, title = 'System & Environment Log', previewLimit }) {
  const dialog = useRef(null)
  const titleId = useId()
  const dialogId = useId()
  const [open, setOpen] = useState(false)
  const { category, followLatest } = options
  const categories = [...new Set(events.map((event) => event.category))].sort()
  if (category && !categories.includes(category)) categories.push(category)
  const entries = category ? events.filter((event) => event.category === category) : events

  function expand() {
    dialog.current.showModal()
    setOpen(true)
  }

  function syncClosed(event) {
    if (!event.currentTarget.open) setOpen(false)
  }

  const expandButton = (
    <button className="icon-button event-log-expand" type="button" aria-label="Expand Log"
      aria-haspopup="dialog" aria-controls={dialogId} title="Expand Log" onClick={expand}>
      <Maximize2 size={15} aria-hidden="true" />
    </button>
  )

  return (
    <>
      <Panel title={title} icon={List} collapsible action={expandButton} className="event-log-panel">
        <EventEntries entries={previewLimit == null ? entries : entries.slice(0, previewLimit)}
          category={category} followLatest={followLatest} label="System events" />
      </Panel>
      <dialog ref={dialog} id={dialogId} className="event-history" aria-labelledby={titleId} onClose={syncClosed}>
        <div className="event-history-layout">
          <header className="event-history-header">
            <h2 id={titleId}><List size={19} aria-hidden="true" /> Event History</h2>
            <button className="icon-button" type="button" aria-label="Close event history" onClick={() => dialog.current.close()}>
              <X size={19} aria-hidden="true" />
            </button>
          </header>
          <div className="event-history-controls">
            <label>
              <span>Category</span>
              <select aria-label="Filter by category" value={category}
                onChange={(event) => setOptions({ ...options, category: event.target.value })}>
                <option value="">All categories</option>
                {categories.map((source) => <option key={source}>{source}</option>)}
              </select>
            </label>
            <button className="icon-button event-follow" type="button" aria-pressed={followLatest}
              title="Keep the newest event in view"
              onClick={() => setOptions({ ...options, followLatest: !followLatest })}>
              <ArrowUpToLine size={14} aria-hidden="true" /> Auto-scroll
            </button>
          </div>
          {open && <EventEntries entries={entries} category={category} followLatest={followLatest} label="Event history entries" />}
        </div>
      </dialog>
    </>
  )
}
