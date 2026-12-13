// Applies the saved theme before first paint. Kept as a file (not inline) so the
// Content-Security-Policy can forbid inline scripts.
;(() => {
  try {
    const stored = localStorage.getItem('fylune:theme')
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const resolved = stored === 'light' || stored === 'dark' ? stored : prefersDark ? 'dark' : 'light'
    document.documentElement.classList.toggle('dark', resolved === 'dark')
    document.documentElement.style.colorScheme = resolved
  } catch {
    // Ignore storage read errors in restricted contexts
  }
})()
