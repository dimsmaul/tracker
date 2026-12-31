;(function () {
  var dark = window.matchMedia('(prefers-color-scheme: dark)')
  function stored() {
    try {
      return window.localStorage.getItem('theme')
    } catch {
      return null
    }
  }
  function apply() {
    var theme = stored()
    document.documentElement.classList.toggle('dark', theme === 'dark' || (theme !== 'light' && dark.matches))
  }
  apply()
  dark.addEventListener('change', apply)
  window.addEventListener('storage', apply)
  window.addEventListener('themechange', apply)
})()
