import { useCallback, useEffect, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router'
import { useBackendHealth } from '../hooks/useBackendHealth.js'
import { useCity } from '../hooks/useCity.js'
import { useInterfacePreferences } from '../hooks/useInterfacePreferences.js'
import { useSystemEvents } from '../hooks/useSystemEvents.js'
import { MobileNavigation, Sidebar } from './Sidebar.jsx'
import StatusBar from './StatusBar.jsx'
import Topbar from './Topbar.jsx'
import '../styles/command-center.css'
import '../styles/city.css'

export default function AppLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const connection = useBackendHealth()
  const city = useCity()
  const interfaceSettings = useInterfacePreferences()
  const events = useSystemEvents(connection.status, city.data)
  const location = useLocation()
  const navigate = useNavigate()
  const { preferences, setPreference } = interfaceSettings
  const onSimulationPage = location.pathname === '/simulation'
  const fullscreen = onSimulationPage && new URLSearchParams(location.search).get('view') === 'fullscreen'
  const closeDrawer = useCallback(() => setDrawerOpen(false), [])

  const exitFullscreen = useCallback(() => {
    navigate('/simulation', { replace: true })
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }, [navigate])

  function enterFullscreen() {
    navigate('/simulation?view=fullscreen', { replace: onSimulationPage })
    document.documentElement.requestFullscreen?.().catch(() => {})
  }

  useEffect(() => {
    if (!fullscreen) {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      return
    }

    function onFullscreenChange() {
      if (!document.fullscreenElement) exitFullscreen()
    }

    function onKeyDown(event) {
      if (event.key === 'Escape') exitFullscreen()
    }

    document.addEventListener('fullscreenchange', onFullscreenChange)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [fullscreen, exitFullscreen])

  return (
    <div
      className="command-center"
      data-sidebar={preferences.collapsed ? 'collapsed' : 'expanded'}
      data-density={preferences.density}
      data-motion={preferences.reducedMotion ? 'reduced' : 'system'}
      data-fullscreen={fullscreen}
    >
      {!fullscreen && (
        <>
          <a href="#command-workspace" className="skip-workspace">Skip to workspace</a>
          <Topbar
            connection={connection}
            onFullscreen={enterFullscreen}
            drawerOpen={drawerOpen}
            onOpenDrawer={() => setDrawerOpen(true)}
          />
          <Sidebar collapsed={preferences.collapsed} onToggle={() => setPreference('collapsed', !preferences.collapsed)} />
          <MobileNavigation open={drawerOpen} onClose={closeDrawer} />
        </>
      )}
      <main id="command-workspace" className="command-workspace" tabIndex={-1}>
        <Outlet context={{
          connection, city, interfaceSettings, events, fullscreen,
          toggleFullscreen: fullscreen ? exitFullscreen : enterFullscreen,
        }} />
      </main>
      {!fullscreen && <StatusBar connection={connection} />}
    </div>
  )
}
