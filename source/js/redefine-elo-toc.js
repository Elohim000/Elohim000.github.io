// APlayer 1.x's bundled smooth-scroll swallows fragment clicks on initial
// load and resolves encoded Chinese IDs incorrectly. For verified article
// TOC links only, stop that listener and let the real anchor default run.
(() => {
  const selector = '.toc-content-container .post-toc a.nav-link[href^="#"], .elo-mobile-toc a.nav-link[href^="#"]'
  const idFor = hash => {
    try { return decodeURIComponent(hash.slice(1)) } catch { return hash.slice(1) }
  }
  // The browser already handles the jump and records its history. Briefly
  // keep the margin if lazy article images move that target after landing.
  let cancelLanding = () => {}
  const keepLanding = (anchor, target, article) => {
    cancelLanding()
    const controller = new AbortController()
    const signal = controller.signal
    const hash = anchor.hash
    let frame = 0
    let timer = 0
    const update = () => {
      frame = 0
      if (!target.isConnected || location.hash !== hash) return
      const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 86
      const offset = target.getBoundingClientRect().top - margin
      const viewport = document.scrollingElement
      if (Math.abs(offset) <= 8 || !viewport) return
      const max = Math.max(0, viewport.scrollHeight - viewport.clientHeight)
      const next = Math.min(max, Math.max(0, window.scrollY + offset))
      if (Math.abs(next - window.scrollY) > 8) window.scrollTo({top: next, behavior: 'instant'})
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
    const observer = 'ResizeObserver' in window ? new ResizeObserver(schedule) : null
    cancelLanding = () => {
      if (frame) cancelAnimationFrame(frame)
      clearTimeout(timer)
      observer?.disconnect()
      controller.abort()
    }
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
      window.addEventListener(type, cancelLanding, {capture: true, passive: true, once: true, signal})
    }
    window.addEventListener('hashchange', schedule, {signal})
    window.addEventListener('scroll', schedule, {passive: true, signal})
    document.addEventListener('swup:visit:end', schedule, {signal})
    article.addEventListener('load', schedule, {capture: true, signal})
    observer?.observe(article)
    schedule()
    timer = setTimeout(cancelLanding, 1600)
  }

  const articleTarget = hash => {
    if (!hash) return null
    const target = document.getElementById(hash.slice(1)) || document.getElementById(idFor(hash))
    const article = target?.closest('.article-content')
    return article ? {target, article} : null
  }
  document.addEventListener('click', event => {
    if (event.defaultPrevented) return
    const anchor = event.target.closest?.(selector)
    if (!anchor?.hash) return
    const destination = articleTarget(anchor.hash)
    if (!destination) return
    const {target, article} = destination
    event.stopPropagation()
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
      const disclosure = anchor.closest('.elo-mobile-toc')
      if (disclosure) disclosure.open = false
      if (window.swup?.hooks && history.state?.source === 'swup') {
        // Keep fragment entries owned by Swup so Back restores the article,
        // not just its URL, after the reader has visited a different page.
        event.preventDefault()
        if (location.hash !== anchor.hash) {
          const url = location.pathname + location.search + anchor.hash
          history.pushState({...history.state, url, eloArticleAnchor: true}, '', url)
        }
        markMobile()
      }
      keepLanding(anchor, target, article)
    }
  }, true)

  const markMobile = () => {
    const active = idFor(location.hash)
    document.querySelectorAll('.elo-mobile-toc a.nav-link').forEach(link => {
      if (active && active === idFor(link.hash)) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
    })
  }
  window.addEventListener('hashchange', markMobile)
  window.addEventListener('pageshow', markMobile)
  document.addEventListener('swup:visit:start', () => cancelLanding())
  const restoreLanding = () => {
    markMobile()
    if (!history.state?.eloArticleAnchor) return
    const destination = articleTarget(location.hash)
    if (destination) keepLanding(location, destination.target, destination.article)
  }
  window.addEventListener('popstate', restoreLanding)
  document.addEventListener('swup:page:view', restoreLanding)
  markMobile()
})()
