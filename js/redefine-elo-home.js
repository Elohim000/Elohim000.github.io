/* Keep the native cover CTA usable when Redefine replaces the page content. */
(() => {
  const selector = '.elo-home > .home-banner-container [onclick="scrollToMain()"]'
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  document.addEventListener('keydown', event => {
    const arrow = event.target.closest?.(selector)
    if (!arrow || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    arrow.click()
  })
  document.addEventListener('click', event => {
    if (!event.target.closest?.(selector)) return
    if (!motion.matches && typeof window.scrollToMain === 'function') return
    event.stopPropagation()
    document.querySelector('.main-content-container')?.scrollIntoView({behavior: 'instant'})
  }, true)

  let pending = 0
  const placeDock = () => {
    pending = 0
    const player = document.getElementById('aplayer')
    if (!player) return
    const arrow = document.querySelector(selector)
    if (!arrow) {
      player.style.removeProperty('--elo-home-dock-lift')
      return
    }
    const widget = player.getBoundingClientRect()
    const body = player.querySelector('.aplayer-body')?.getBoundingClientRect()
    if (!widget.width || !body?.width) return
    const control = arrow.getBoundingClientRect()
    const base = (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) * .92
    const h = window.innerHeight
    const height = Math.max(widget.height, body.height)
    const left = Math.min(widget.left, body.left)
    const right = Math.max(widget.right, body.right)
    const overlaps = control.width > 0 && control.bottom > h - base - height - 8 &&
      control.top < h - base + 6 && control.left < right + 6 && control.right > left - 6
    const value = (overlaps ? Math.ceil(h - control.top + 9) : 0) + 'px'
    if (player.style.getPropertyValue('--elo-home-dock-lift') !== value) {
      player.style.setProperty('--elo-home-dock-lift', value)
    }
  }
  const schedule = () => { if (!pending) pending = requestAnimationFrame(placeDock) }
  const observer = 'ResizeObserver' in window ? new ResizeObserver(schedule) : null
  const observePage = () => {
    observer?.disconnect()
    for (const element of [document.getElementById('aplayer'), document.querySelector(selector)]) {
      if (element) observer?.observe(element)
    }
    schedule()
  }
  window.addEventListener('resize', schedule, {passive: true})
  window.addEventListener('scroll', schedule, {passive: true})
  window.visualViewport?.addEventListener('resize', schedule, {passive: true})
  document.addEventListener('swup:page:view', observePage)
  observePage()
})()
