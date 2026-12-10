// A new post must start at its top before Swup paints its first frame.
// The old page's position is already cached by Swup at visit:start.
(() => {
  const bind = swup => {
    if (!swup?.hooks) return
    swup.hooks.before('content:replace', (visit, {page} = {}) => {
      if (visit.history?.popstate || visit.to?.hash || !visit.scroll?.reset) return
      const incoming = page?.html
      const isPost = typeof incoming === 'string'
        ? incoming.includes('class="post-page-container')
        : /^\/\d{4}\/\d{2}\/\d{2}\//.test(visit.to?.url || '')
      if (isPost && window.scrollY > 0) window.scrollTo({top: 0, left: 0, behavior: 'instant'})
    })
  }
  if (window.swup?.hooks) bind(window.swup)
  else window.addEventListener('redefine:swup:ready', event => bind(event.detail?.swup), {once: true})
})()
