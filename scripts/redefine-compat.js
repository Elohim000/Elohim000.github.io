// Only the nickname is required for guest comments.
hexo.extend.filter.register('after_render:html', html =>
  html.replace('href="/css/style.css"', 'href="/css/style.css?v=20261218"')
    .replace("requiredMeta: ['nick', 'mail']", "requiredMeta: ['nick']"))

// Integration for pinned Redefine 2.9.0. Articles and the theme are kept intact.
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// Stylus and the page templates must see the same configuration.
hexo.extend.filter.register('before_generate', () => {
  if (hexo.config.theme !== 'redefine') return
  const server = process.env.WALINE_SERVER_URL?.trim()
  if (server) {
    if (!/^https:\/\/[a-z0-9.-]+\/?$/i.test(server)) throw Error('WALINE_SERVER_URL must be an HTTPS origin')
    hexo.theme.config.comment.enable = true
    hexo.theme.config.comment.config.waline.serverUrl = new URL(server).origin
  }
})

hexo.extend.filter.register('template_locals', locals => {
  if (hexo.config.theme !== 'redefine') return locals
  if (locals.page.template === 'bookmarks') {
    for (const [i, group] of locals.theme.bookmarks.entries()) {
      const color = ['#276c8b','#735167','#376b60','#46568b','#99552f'][i % 5]
      for (const item of group.items) {
        if (item.image) continue
        const mark = escape(Array.from(item.name)[0].toUpperCase())
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="'+color+'"/><text x="24" y="33" text-anchor="middle" font-family="sans-serif" font-size="25" fill="white">'+mark+'</text></svg>'
        item.image = 'data:image/svg+xml,' + encodeURIComponent(svg)
      }
    }
  }
  // The real Redefine preloader belongs only to the first landing page.
  const homeEntry = /^(?:\/|index\.html)?$/.test(String(locals.path || ''))
  if (locals.theme.global?.preloader?.enable && !homeEntry) {
    locals.theme = { ...locals.theme, global: { ...locals.theme.global,
      preloader: { ...locals.theme.global.preloader, enable: false }
    }}
  }
  // Redefine checks cover before banner in the article (unlike the cards).
  if (locals.page.layout === 'post' && locals.page.top_img) {
    locals.page.thumbnail ??= locals.page.cover
    locals.page.cover = locals.page.top_img
    locals.page.banner ??= locals.page.top_img
  }
  return locals
})

hexo.extend.filter.register('after_render:html', html => {
  if (hexo.config.theme !== 'redefine' || !html.includes('class="home-banner-container ')) return html
  const home = hexo.theme.config.home_banner
  const subtitle = home.subtitle || {}
  const quotes = (Array.isArray(subtitle.text) ? subtitle.text : [subtitle.text]).filter(value => typeof value === 'string' && value)
  if (!quotes.length) return html
  const firstQuote = escape(quotes[0])
  const wordmark = escape(home.title || hexo.config.title)
  const startupCss = "/* Skin the real Redefine preloader. Only that existing element animates. */\nhtml.elo-theme-opening {\n  --elo-opening-paper:#f5f2eb;\n  --elo-opening-ink:#23333a;\n  background:var(--elo-opening-paper);\n}\nhtml.dark.elo-theme-opening {\n  --elo-opening-paper:#191a1d;\n  --elo-opening-ink:#eeeae4;\n}\n.preloader.elo-native-opening {display:none!important}\nhtml.elo-theme-opening .preloader.elo-native-opening {\n  display:flex!important;\n  pointer-events:none;\n  width:100%;\n  height:100%;\n  margin:0;\n  box-sizing:border-box;\n  background:var(--elo-opening-paper)!important;\n  transition:none;\n  animation:var(--elo-opening-curtain,elo-opening-out) var(--elo-opening-duration,2.24s) cubic-bezier(.4,0,.3,1) both;\n}\n.elo-native-opening .ml13 {\n  font-family:\"Elo Sea Cover Serif\",\"Noto Serif SC\",\"Songti SC\",SimSun,Georgia,serif;\n  font-size:clamp(2.05rem,7vw,3.8rem)!important;\n  font-weight:580;\n  letter-spacing:.04em;\n  line-height:1.20;\n  white-space:nowrap;\n  color:var(--elo-opening-ink);\n}\nhtml.elo-theme-opening .elo-native-opening .ml13 {\n  animation:elo-opening-word 2.24s cubic-bezier(.35,.04,.27,1) both;\n}\n@keyframes elo-opening-word {\n  0%,7% {clip-path:inset(0 100% 0 0);opacity:0}\n  13% {opacity:1}\n  46%,73% {clip-path:inset(0 0 0 0);opacity:1}\n  81%,100% {clip-path:inset(0 0 0 0);opacity:0}\n}\n@keyframes elo-opening-out {\n  0%,82% {opacity:1}\n  100% {opacity:0}\n}\n.elo-home .right-side-tools-container.hide {visibility:hidden;opacity:0;pointer-events:none}\n@media(prefers-reduced-motion:reduce){\n  html.elo-theme-opening .preloader.elo-native-opening {display:none!important}\n}\n"
  // The optional two-line opening is explicitly configured for this release.
  // An unconfigured build uses Redefine's configured wordmark.
  const opening = hexo.theme.config.global?.preloader
  const privateOpeningLines = opening?.opening_lines ?? opening?.private_opening_lines
  const poem = Array.isArray(privateOpeningLines) && privateOpeningLines.length === 2 &&
    privateOpeningLines.every(value => typeof value === 'string' && value.trim())
  const openingLinesCss = poem ? `
html.elo-theme-opening .elo-native-opening.elo-lyric-opening {
  --elo-opening-duration:3.2s;
  --elo-opening-curtain:elo-opening-lyric-out;
}
html.elo-theme-opening .elo-lyric-opening .ml13 {
  display:grid;
  grid-template-columns:minmax(0,1fr);
  row-gap:clamp(12px,2.3vh,25px);
  width:min(36rem,calc(100vw - clamp(42px,12vw,120px)));
  margin:0;
  font-size:clamp(1.25rem,5vw,2.65rem)!important;
  font-weight:560;
  line-height:1.42;
  letter-spacing:.06em;
  text-align:left;
  white-space:normal;
  animation:none;
}
.elo-lyric-opening .elo-opening-line {
  display:block;
  max-width:100%;
  opacity:0;
  white-space:nowrap;
}
html.elo-theme-opening .elo-lyric-opening .elo-opening-line:first-child {
  justify-self:start;
  animation:elo-opening-lyric-left var(--elo-opening-duration) linear both;
}
html.elo-theme-opening .elo-lyric-opening .elo-opening-line:last-child {
  justify-self:end;
  animation:elo-opening-lyric-right var(--elo-opening-duration) linear both;
}
@keyframes elo-opening-lyric-left {
  0%,5% {opacity:0;transform:translate(-10px,3px);filter:blur(1.5px)}
  50%,83% {opacity:1;transform:translate(0,0);filter:blur(0)}
  89%,100% {opacity:0;transform:translate(0,-2px);filter:blur(0)}
}
@keyframes elo-opening-lyric-right {
  0%,17% {opacity:0;transform:translate(10px,3px);filter:blur(1.5px)}
  62%,83% {opacity:1;transform:translate(0,0);filter:blur(0)}
  89%,100% {opacity:0;transform:translate(0,-2px);filter:blur(0)}
}
@keyframes elo-opening-lyric-out {
  0%,90% {opacity:1}
  100% {opacity:0}
}
` : ''
  const startupCode = "(function startOpening() {\n  const root = document.documentElement\n  const motion = matchMedia('(prefers-reduced-motion: reduce)')\n  const nav = performance.getEntriesByType('navigation')[0]?.type\n  let internal = false\n  try { internal = Boolean(document.referrer) && new URL(document.referrer).origin === location.origin } catch {}\n  if (motion.matches || location.hash || nav === 'back_forward' || (internal && nav !== 'reload')) return\n  if (document.hidden) {\n    document.addEventListener('visibilitychange', startOpening, {once:true})\n    return\n  }\n  root.classList.add('elo-theme-opening')\n  let deadline = 0\n  const guardWheel = event => {\n    if (root.classList.contains('elo-theme-opening') && event.cancelable && !event.ctrlKey && !event.metaKey) {\n      event.preventDefault()\n    }\n  }\n  window.addEventListener('wheel', guardWheel, {capture:true, passive:false})\n  const isCurtain = event => (event.animationName === 'elo-opening-out' || event.animationName === 'elo-opening-lyric-out') && event.target.classList.contains('elo-native-opening')\n  function finish() {\n    if (!root.classList.contains('elo-theme-opening')) return\n    root.classList.remove('elo-theme-opening')\n    window.removeEventListener('wheel', guardWheel, true)\n    clearTimeout(deadline)\n    document.dispatchEvent(new Event('elo:opening-finished'))\n  }\n  root.addEventListener('animationend', event => {\n    if (isCurtain(event)) finish()\n  })\n  // Intentional click, keyboard or touch still dismisses; wheel stays blocked until the curtain ends.\n  for (const trigger of ['pointerdown','keydown','touchstart']) {\n    window.addEventListener(trigger,finish,{once:true,passive:true,capture:true})\n  }\n  window.addEventListener('pageshow', event => { if (event.persisted) finish() })\n  window.addEventListener('pagehide',finish)\n  document.addEventListener('visibilitychange', () => { if (document.hidden) finish() })\n  motion.addEventListener('change', () => { if (motion.matches) finish() })\n  root.addEventListener('animationstart', event => {\n    if (isCurtain(event)) {\n      clearTimeout(deadline)\n      const duration = getComputedStyle(event.target).animationDuration\n      const ms = parseFloat(duration) * (duration.endsWith(\"ms\") ? 1 : 1000)\n      deadline = setTimeout(finish,(Number.isFinite(ms) ? ms : 3200) + 300)\n    }\n  })\n  // Loading CSS can delay the actual first frame. Until then this is only a safety cap.\n  deadline = setTimeout(finish,7500)\n})()\n"
  // Reuse the theme-generated preloader and its configured wordmark. Only its
  // inline animation driver is replaced, to keep first paint deterministic.
  const native = /<div class="preloader">(\s*<h2 class="ml13">[\s\S]*?<\/h2>)\s*<script>[\s\S]*?<\/script>\s*<\/div>/
  const hasNative = native.test(html)
  // Run after the native synchronous storage/OS color resolver, not before it.
  // The theme's html.light/dark class is the only source of truth for our colors.
  const modeBootstrap = /(<script>\s*\(function\(\)\s*\{\s*const THEME_KEY = "REDEFINE-THEME-STATUS";[\s\S]*?<\/script>)/
  const startOpening = hasNative ? '<script>' + startupCode + '</script>' : ''
  return html
    .replace(native, (_, wordmark) => {
      const content = poem ? '<h2 class="ml13 elo-opening-lines">' +
        privateOpeningLines.map(line => '<span class="elo-opening-line">' + escape(line.trim()) + '</span>').join('') + '</h2>' : wordmark
      return '<div class="preloader elo-native-opening' + (poem ? ' elo-lyric-opening' : '') + '" aria-hidden="true">' + content + '</div>'
    })
    .replace('<head>', '<head><style>' + startupCss + openingLinesCss + '</style>')
    .replace(modeBootstrap, (_, resolveTheme) => resolveTheme + startOpening)
    .replace('<div class="right-side-tools-container">','<div class="right-side-tools-container hide">')
    .replace('<main class="page-container" id="swup">','<main class="page-container elo-home" id="swup">')
    .replace('class="home-banner-container ', 'class="home-banner-container elo-hero ')
    .replace(/(<div class="description [^"]+"[^>]*>)\s*[^<]+(?=<p><i id="subtitle")/,
      (_, description) => description + '<span class="elo-site-wordmark">' + wordmark + '</span>')
    .replace('<p><i id="subtitle"></i></p>', '<p><i id="subtitle" aria-hidden="true">' + firstQuote +
      '</i><span class="elo-static-subtitle">' + firstQuote + '</span></p>')
    .replaceAll('alt="home-banner-background"', 'alt="" fetchpriority="high"')
    .replace('<a target="_blank" href="https://github.com/Elohim000">','<a target="_blank" rel="noopener" aria-label="GitHub 个人主页" href="https://github.com/Elohim000">')
    .replace(/(<span class="social-contact-item email">\s*)<a href="(mailto:[1-9]\d{4,11}@qq\.com)">(?=\s*<i class="fa-brands fa-qq fa-fw fa-lg")/,
      (_, item, mail) => item + '<a href="' + mail + '" aria-label="QQ 邮箱" title="QQ 邮箱">')
    // Restore Redefine's own arrow, SVG font icon, classes, and click handler.
    .replace('onclick="scrollToMain()"', 'onclick="scrollToMain()" role="button" tabindex="0" aria-label="阅读最新文章"')
    .replace('</head>', '<link rel="preload" href="/fonts/elo-sea-cover-serif.woff2" as="font" type="font/woff2" crossorigin></head>')
})

// Provide keyboard operations for the existing native navbar controls.
hexo.extend.filter.register('after_render:html', html => {
  if (hexo.config.theme !== 'redefine') return html
  return html.replace(/<header class="navbar-container[^"]*"[^>]*>[\s\S]*?<\/header>/, header => header
    .replace(/<a class="active"(?=\s+href=)/g, '<a class="active" aria-current="page"')
    .replace('<li class="navbar-item search search-popup-trigger">', '<li class="navbar-item search search-popup-trigger" data-elo-nav-action role="button" tabindex="0" aria-label="站内搜索">')
    .replace('<div class="icon-item search search-popup-trigger">', '<div class="icon-item search search-popup-trigger" data-elo-nav-action role="button" tabindex="0" aria-label="站内搜索">')
    .replace('<div class="icon-item navbar-bar">', '<div class="icon-item navbar-bar" data-elo-nav-action role="button" tabindex="0" aria-label="导航菜单" aria-controls="elo-mobile-navbar" aria-expanded="false">')
    .replace('<div class="navbar-drawer ', '<div id="elo-mobile-navbar" inert aria-hidden="true" class="navbar-drawer '))
})

// The card styles only load on pages where Redefine has actually rendered APlayer.
hexo.extend.filter.register('after_render:html', html => {
  if (hexo.config.theme !== 'redefine' || !html.includes('id="aplayer"')) return html
  const card = '<link rel="stylesheet" href="/css/redefine-elo-player-card.css"><script defer src="/js/redefine-elo-player-card.js"></script>'
  const stable = '<style>#aplayer.elo-player-initial.aplayer-narrow .aplayer-info,#aplayer.elo-player-initial.aplayer-narrow .aplayer-list{visibility:hidden!important}#aplayer.elo-player-initial .aplayer-body,#aplayer.elo-player-initial .aplayer-info,#aplayer.elo-player-initial .aplayer-miniswitcher .aplayer-icon{transition:none!important;animation:none!important}</style>'
  // This playlist uses the site's photo for every track. Only substitute those
  // shared covers, not an intended album-specific image on a future playlist.
  const banner = hexo.theme.config.home_banner?.image
  const tracks = hexo.theme.config.plugins?.aplayer?.audios
  const localPhoto = value => typeof value === 'string' && /^\/(?!\/)[\w./-]+$/.test(value)
  const themed = banner && localPhoto(banner.light) && localPhoto(banner.dark) &&
    banner.light !== banner.dark && Array.isArray(tracks) && tracks.length &&
    tracks.every(track => track?.cover === banner.light)
  const art = themed
    ? '<style>html.dark #aplayer.elo-theme-art .aplayer-pic{background-image:url(' + JSON.stringify(banner.dark) +
      '),url(' + JSON.stringify(banner.light) + ')!important;background-position:40% center}</style>'
    : ''
  return html
    .replace('<div id="aplayer"></div>', '<div id="aplayer" class="aplayer-narrow elo-player-initial' + (themed ? ' elo-theme-art' : '') + '"></div>')
    .replace('</head>', stable + art + card + '</head>')
})

// Redefine hides its desktop TOC below 769px. On small screens expose the same
// Hexo-generated list as a compact native disclosure just before the article.
hexo.extend.filter.register('after_render:html', html => {
  if (hexo.config.theme !== 'redefine') return html
  const toc = html.match(/<div class="post-toc">[\s\S]*?(<ol class="nav">[\s\S]*?<\/ol>)\s*<\/div>/)
  if (!toc || !toc[1].includes('class="nav-link"')) return html
  return html.replace(/<div class="article-content markdown-body [^"]+">/,
    content => content + '<details class="elo-mobile-toc"><summary>文章目录</summary>' + toc[1] + '</details>')
})

// Swup should replace only Redefine pages. A standalone campus map and
// direct downloads must remain normal links, not AJAX page transitions.
hexo.extend.filter.register('after_render:html', html => {
  if (hexo.config.theme !== 'redefine' || !html.includes('id="swup"')) return html
  const tools = Object.values(hexo.theme.config.navbar.links.妙妙小工具?.submenus || {})
  return html.replace(/<a\b[^>]*>/gi, link => {
    const url = link.match(/\shref=(["'])([^"']+)\1/i)?.[2]
    if (!url || !/^\/(?!\/)/.test(url) || /\sdata-no-swup(?=\s|=|>)/i.test(link)) return link
    const path = url.split(/[?#]/)[0]
    return tools.includes(url) || /^(?:\/campus-map(?:\/|$)|\/files\/)|\.(?:pdf|zip)$/i.test(path)
      ? link.replace(/^<a\b/i, '<a data-no-swup')
      : link
  })
})

// Collapse the single-year copyright range in the rendered footer, without
// clearing Redefine's start timestamp which also powers the live timer.
hexo.extend.filter.register('after_render:html', html => {
  if (hexo.config.theme !== 'redefine' || !html.includes('class="footer ')) return html
  return html.replace(/(<footer\b[^>]*>[\s\S]*?&copy;)\s*<span>(\d{4})<\/span>\s*-\s*(\d{4})/i,
    (range, prefix, first, last) => first === last ? prefix + ' ' + last : range)
})
