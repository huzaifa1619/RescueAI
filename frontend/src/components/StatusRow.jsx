export default function StatusRow({ icon, name, detail, status, tone }) {
  return (
    <div className="status-row">
      <dt>
        <span className="status-icon">{icon}</span>
        <span>
          <span className="status-name">{name}</span>
          <span className="status-detail">{detail}</span>
        </span>
      </dt>
      <dd>
        <span className="status-indicator" data-tone={tone}>
          <span className="status-dot" aria-hidden="true" />
          {status}
        </span>
      </dd>
    </div>
  )
}
