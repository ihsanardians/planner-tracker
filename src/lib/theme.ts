export type ColorSchemePreference = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'planner-tracker-color-scheme'

export function getStoredColorScheme(): ColorSchemePreference {
  try {
    const val = localStorage.getItem(STORAGE_KEY)
    if (val === 'light' || val === 'dark' || val === 'system') return val
  } catch {
    // Ignore storage access errors in private/sandboxed contexts
  }
  // Default to Ember Studio's signature warm light palette
  return 'light'
}

export function applyColorScheme(preference: ColorSchemePreference): void {
  const meta = document.querySelector('meta[name="color-scheme"]')
  if (meta) {
    meta.setAttribute('content', preference === 'system' ? 'light dark' : preference)
  }
  try {
    localStorage.setItem(STORAGE_KEY, preference)
  } catch {
    // Ignore storage access errors
  }
}

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function initThemeSyncListener(onChange: (pref: ColorSchemePreference) => void): () => void {
  const handler = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) {
      const next: ColorSchemePreference =
        event.newValue === 'light' || event.newValue === 'dark' || event.newValue === 'system'
          ? event.newValue
          : 'light'
      applyColorScheme(next)
      onChange(next)
    }
  }
  window.addEventListener('storage', handler)
  return () => window.removeEventListener('storage', handler)
}
