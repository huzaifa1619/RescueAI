import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'

export default function Panel({ title, icon: Icon, children, collapsible = false, action, className = '' }) {
  const [expanded, setExpanded] = useState(true)
  const headingId = useId()
  const contentId = useId()

  return (
    <section className={`command-panel ${className}`} aria-labelledby={headingId}>
      <header className="panel-heading">
        <h2 id={headingId}>
          {Icon && <Icon size={19} aria-hidden="true" />}
          {title}
        </h2>
        {action}
        {collapsible && (
          <button
            type="button"
            className="icon-button panel-toggle"
            aria-label={`${expanded ? 'Collapse' : 'Expand'} ${title}`}
            aria-controls={contentId}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            <ChevronDown size={17} aria-hidden="true" />
          </button>
        )}
      </header>
      <div id={contentId} className="panel-content" hidden={!expanded}>{children}</div>
    </section>
  )
}
