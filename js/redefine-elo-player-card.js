// Keep the native Redefine/APlayer UI and move its live lyric node, not a copy.
(() => {
  const root = document.getElementById('aplayer')
  if (!root) return
  const query = selector => root.querySelector(selector)
  const list = query('.aplayer-list')
  const menu = query('.aplayer-icon-menu')
  const dock = query('.aplayer-body')
  const close = query('.aplayer-miniswitcher button')
  const cc = query('.aplayer-icon-lrc')
  const lyrics = query('.aplayer-lrc')
  const lines = lyrics?.querySelector('.aplayer-lrc-contents')
  if (!list || !menu || !close || !dock) return

  if (lyrics && lines) {
    lyrics.id = 'elo-page-lyrics'
    lyrics.setAttribute('role', 'region')
    lyrics.setAttribute('aria-label', '页面下方歌词')
    const host = document.createElement('div')
    host.className = 'aplayer aplayer-fixed elo-native-captions'
    host.appendChild(lyrics)
    document.body.appendChild(host)
    cc?.setAttribute('aria-controls', lyrics.id)
  }

  const label = (element, name) => { if (element) element.setAttribute('aria-label', name) }
  const keyTarget = (element, name) => {
    if (!element) return
    element.setAttribute('role', 'button')
    element.tabIndex = 0
    label(element, name)
    element.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      element.click()
    })
  }
  keyTarget(query('.aplayer-icon-back'), '上一首')
  keyTarget(query('.aplayer-icon-forward'), '下一首')
  keyTarget(query('.aplayer-icon-play'), '播放')
  keyTarget(query('.aplayer-pic'), '播放')
  label(menu, '歌单')
  label(cc, '歌词')
  label(query('.aplayer-icon-volume-down'), '音量')
  label(query('.aplayer-icon-loop'), '循环方式')
  label(query('.aplayer-icon-order'), '播放顺序')
  root.querySelectorAll('.aplayer-list li').forEach(row => keyTarget(row, '播放 ' + (row.querySelector('.aplayer-list-title')?.textContent || '')))

  // Leave the caption at the film-style bottom center. Lift it only when it
  // would cover one of the actual controls at the bottom of the current view.
  const pageControls = () => Array.from(document.querySelectorAll(
    '.elo-hero [onclick="scrollToMain()"], .elo-hero .social-contacts, .right-side-tools-container'
  ))
  let request = 0
  const placeLyrics = () => {
    request = 0
    if (!lyrics || lyrics.classList.contains('aplayer-lrc-hide')) return
    const caption = lyrics.getBoundingClientRect()
    if (!caption.width || !caption.height) return
    const h = window.innerHeight
    const minimum = Math.max(13, parseFloat(getComputedStyle(dock).bottom) || parseFloat(getComputedStyle(root).bottom) || 0)
    let lower = minimum
    const controls = [root, dock, ...pageControls()].flatMap(element => {
      const style = getComputedStyle(element)
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < .05) return []
      const rect = element.getBoundingClientRect()
      if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= h) return []
      if (rect.right + 6 <= caption.left || rect.left - 6 >= caption.right) return []
      return [rect]
    })
    for (let i = 0; i < controls.length; i++) {
      for (const rect of controls) {
        if (rect.top - 7 < h - lower && rect.bottom + 7 > h - lower - caption.height) {
          lower = Math.max(lower, h - rect.top + 8)
        }
      }
    }
    const value = Math.round(Math.min(Math.max(0,h - caption.height - 5), lower)) + 'px'
    if (lyrics.style.getPropertyValue('--elo-lyric-bottom') !== value) {
      lyrics.style.setProperty('--elo-lyric-bottom', value)
    }
  }
  const schedule = () => { if (!request) request = requestAnimationFrame(placeLyrics) }
  const rememberCc = () => {
    if (lyrics && cc) cc.setAttribute('aria-pressed', String(!lyrics.classList.contains('aplayer-lrc-hide')))
    schedule()
  }

  const syncLyricLine = () => {
    if (!lyrics || !lines) return
    const current = lines.querySelector('.aplayer-lrc-current')
    const wait = current?.textContent.trim() === '\u2060'
    if (wait !== lyrics.hasAttribute('data-elo-waiting-vocal')) {
      if (wait) lyrics.setAttribute('data-elo-waiting-vocal','true')
      else lyrics.removeAttribute('data-elo-waiting-vocal')
    }
    schedule()
  }

  const sync = () => {
    const narrow = root.classList.contains('aplayer-narrow')
    // APlayer's fixed player starts listFolded. Folding the whole dock also
    // resets that default; explicit playlist toggles and Swup visits don't.
    if (narrow && !list.classList.contains('aplayer-list-hide')) menu.click()
    label(close, narrow ? '展开音乐播放器' : '收起音乐播放器')
    close.setAttribute('aria-expanded', String(!narrow))
    menu.setAttribute('aria-expanded', String(!list.classList.contains('aplayer-list-hide')))
    const rows = Array.from(list.querySelectorAll('li'))
    const active = Math.max(0, rows.findIndex(row => row.classList.contains('aplayer-list-light')))
    const instrumental = window.theme?.plugins?.aplayer?.audios?.[active]?.instrumental === true
    lines?.setAttribute('data-elo-empty', instrumental ? '纯音乐' : '暂无歌词 · 可添加同名 LRC')
    const playerAction = query('.aplayer-pic .aplayer-pause') ? '暂停' : '播放'
    label(query('.aplayer-icon-play'), playerAction)
    label(query('.aplayer-pic'), playerAction)
    rememberCc()
  }
  new MutationObserver(sync).observe(root, {subtree:true,attributes:true,attributeFilter:['class']})
  if (lyrics) {
    new MutationObserver(rememberCc).observe(lyrics,{attributes:true,attributeFilter:['class']})
    if (lines) new MutationObserver(syncLyricLine).observe(lines,{childList:true,subtree:true,attributes:true,attributeFilter:['class']})
    syncLyricLine()
    const ro = 'ResizeObserver' in window ? new ResizeObserver(schedule) : null
    const watchPage = () => {
      ro?.disconnect()
      for (const element of [root, dock, lyrics, ...pageControls()]) ro?.observe(element)
      schedule()
    }
    document.addEventListener('swup:page:view', watchPage)
    watchPage()
    window.addEventListener('scroll',schedule,{passive:true})
    window.addEventListener('resize',schedule,{passive:true})
    window.visualViewport?.addEventListener('resize',schedule,{passive:true})
    document.addEventListener('transitionend',schedule)
  }
  sync()
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('elo-player-initial')))
})()
