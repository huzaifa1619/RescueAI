import { useEffect, useState } from 'react'

const connectionMessages = {
  online: 'Backend connection established.',
  offline: 'Backend health check failed.',
}

export function useSystemEvents(status) {
  const [events, setEvents] = useState(() => [
    { id: 0, time: new Date(), category: 'System', severity: 'info', message: 'Command center initialized.' },
  ])

  useEffect(() => {
    if (!connectionMessages[status]) return

    // Defer the event until the connection state has been rendered.
    const frame = requestAnimationFrame(() => {
      const time = new Date()
      setEvents((previous) => [
        {
          id: previous[0].id + 1,
          time,
          category: 'Backend',
          severity: status === 'offline' ? 'warning' : 'success',
          message: connectionMessages[status],
        },
        ...previous.slice(0, 29),
      ])
    })
    return () => cancelAnimationFrame(frame)
  }, [status])

  return events
}
