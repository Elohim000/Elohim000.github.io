(() => {
  const toggleSelector = '.navbar-container [aria-controls="elo-mobile-navbar"]'
  const getDrawer = () => document.getElementById('elo-mobile-navbar')
  const syncDrawer = () => {
    const toggle = document.querySelector(toggleSelector)
    const drawer = getDrawer()
    if (!toggle || !drawer) return
    const open = document.body.classList.contains('navbar-drawer-show')
    toggle.setAttribute('aria-expanded', String(open))
    drawer.inert = !open
    drawer.setAttribute('aria-hidden', String(!open))
  }
  new MutationObserver(syncDrawer).observe(document.body, {attributes: true, attributeFilter: ['class']})
  const closeDrawer = () => {
    document.body.classList.remove('navbar-drawer-show')
    syncDrawer()
  }
  document.addEventListener('swup:page:view', closeDrawer)
  // Let the official delegate process the original anchor click before clearing
  // the drawer. Synthesizing a second click would toggle the old drawer twice.
  document.addEventListener('swup:visit:start', () => queueMicrotask(closeDrawer))
  syncDrawer()
  document.addEventListener('keydown', event => {
    const drawer = getDrawer()
    const toggle = document.querySelector(toggleSelector)
    if (event.key === 'Escape' && drawer?.contains(event.target) && !drawer.inert && toggle) {
      event.preventDefault()
      toggle.click()
      toggle.focus()
      return
    }
    const action = event.target.closest?.('.navbar-container [data-elo-nav-action]')
    if (!action || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    action.click()
  })
})()
