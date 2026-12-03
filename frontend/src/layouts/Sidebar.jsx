import { useEffect, useRef } from 'react'
import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react'
import { NavLink } from 'react-router'
import { routes } from '../content/commandCenter.js'

function Navigation({ id, onNavigate, tooltips = false }) {
  return (
    <nav id={id} className="section-navigation" aria-label="Command center">
      {routes.map(({ path, label, icon: Icon }) => (
        <NavLink key={path} to={path} end onClick={onNavigate} aria-label={label}>
          <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
          <span className={tooltips ? 'navigation-label' : undefined}>{label}</span>
        </NavLink>
      ))}
    </nav>
  )
}

export function Sidebar({ collapsed, onToggle }) {
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar'

  return (
    <aside className="command-sidebar" aria-label="Application sidebar">
      <Navigation id="desktop-navigation" tooltips />
      <button className="sidebar-toggle" type="button" aria-label={label} aria-expanded={!collapsed}
        aria-controls="desktop-navigation" onClick={onToggle}>
        {collapsed ? <PanelLeftOpen size={19} aria-hidden="true" /> : <PanelLeftClose size={19} aria-hidden="true" />}
        <span className="navigation-label">{label}</span>
      </button>
    </aside>
  )
}

export function MobileNavigation({ open, onClose }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    if (!open) return
    const mobile = window.matchMedia('(max-width: 850px)')
    function onViewportChange(event) {
      if (!event.matches) onClose()
    }
    mobile.addEventListener('change', onViewportChange)
    return () => mobile.removeEventListener('change', onViewportChange)
  }, [open, onClose])

  return (
    <dialog id="mobile-navigation" className="mobile-navigation" aria-labelledby="mobile-navigation-title"
      ref={dialogRef} onClose={onClose}>
      <header>
        <strong id="mobile-navigation-title">RescueAI Navigation</strong>
        <button className="icon-button" type="button" aria-label="Close navigation" onClick={onClose}>
          <X size={21} aria-hidden="true" />
        </button>
      </header>
      <Navigation onNavigate={onClose} />
    </dialog>
  )
}
