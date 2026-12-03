import { useState } from 'react'

const storageKey = 'rescueai.interface-preferences'
const defaults = { collapsed: false, reducedMotion: false, density: 'comfortable' }

function readPreferences() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(storageKey))
    return {
      collapsed: stored?.collapsed === true,
      reducedMotion: stored?.reducedMotion === true,
      density: stored?.density === 'compact' ? 'compact' : defaults.density,
    }
  } catch {
    return defaults
  }
}

export function useInterfacePreferences() {
  const [preferences, setPreferences] = useState(readPreferences)

  function save(next) {
    setPreferences(next)
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next))
    } catch {
      // The preferences still apply for this session when storage is unavailable.
    }
  }

  return {
    preferences,
    setPreference: (name, value) => save({ ...preferences, [name]: value }),
    resetPreferences: () => save(defaults),
  }
}
