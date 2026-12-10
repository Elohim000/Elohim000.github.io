// Keep Redefine's native disclosure and transitions. This only makes the
// existing desktop toggle available to the keyboard and announces its state.
(() => {
  const selector = '.post-tools .page-aside-toggle'
  let observer
  const initPanelAccess = () => {
    observer?.disconnect()
    const post = document.querySelector('#swup .post-page-container')
    const panel = post?.querySelector('.toc-content-container')
    const toggle = document.querySelector(selector)
    if (!post || !panel || !toggle) return
    panel.id ||= 'elo-desktop-toc'
    toggle.setAttribute('role', 'button')
    toggle.setAttribute('aria-label', '文章目录')
    toggle.setAttribute('aria-controls', panel.id)
    toggle.tabIndex = 0
    const sync = () => {
      const open = post.classList.contains('show-toc')
      toggle.setAttribute('aria-expanded', String(open))
      if (!open && panel.contains(document.activeElement)) toggle.focus({preventScroll: true})
      panel.inert = !open
    }
    observer = new MutationObserver(sync)
    observer.observe(post, {attributes: true, attributeFilter: ['class']})
    sync()
  }
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || (event.key !== 'Enter' && event.key !== ' ')) return
    const toggle = event.target.closest?.(selector)
    if (!toggle || event.repeat) return
    event.preventDefault()
    toggle.click()
  })
  document.addEventListener('swup:page:view', initPanelAccess)
  initPanelAccess()
})()
