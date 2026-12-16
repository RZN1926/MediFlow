export type Theme = 'light' | 'dark'

const KEY = 'mf-theme'

export function currentTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

export function applyTheme(theme: Theme, persist = true) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  document.documentElement.style.colorScheme = theme
  if (persist) {
    try {
      localStorage.setItem(KEY, theme)
    } catch {
      /* без сохранения тоже работает */
    }
  }
}