import * as React from 'react'
import { idbVault, type ThemePreference } from '@/lib/storage/idb-vault'
import { ThemeContext } from './useTheme'

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function getInitialTheme(): ThemePreference {
  try {
    const stored = localStorage.getItem('fylune:theme')
    if (stored === 'light' || stored === 'dark' || stored === 'system') {
      return stored
    }
  } catch {
    // Ignore storage read errors
  }
  return 'system'
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<ThemePreference>(getInitialTheme)
  const [systemTheme, setSystemTheme] = React.useState<'light' | 'dark'>(getSystemTheme)

  React.useEffect(() => {
    void idbVault.get('theme').then((saved) => {
      if (saved) setThemeState(saved)
    })
  }, [])

  React.useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setSystemTheme(media.matches ? 'dark' : 'light')
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  const resolvedTheme: 'light' | 'dark' = theme === 'system' ? systemTheme : theme

  React.useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', resolvedTheme === 'dark')
    root.style.colorScheme = resolvedTheme
  }, [resolvedTheme])

  const setTheme = React.useCallback((next: ThemePreference) => {
    setThemeState(next)
    try {
      localStorage.setItem('fylune:theme', next)
    } catch {
      // Ignore storage write errors
    }
    void idbVault.set('theme', next)
  }, [])

  const value = React.useMemo(
    () => ({ theme, resolvedTheme, setTheme }),
    [theme, resolvedTheme, setTheme],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
