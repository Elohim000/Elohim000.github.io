'use strict';
// Optional title override for Redefine's native homepage sidebar only.
// With no custom title, preserve the theme's HTML byte-for-byte.
hexo.extend.filter.register('after_render:html', html => {
  if (hexo.config.theme !== 'redefine') return html;
  const title = hexo.theme.config.home?.sidebar?.title;
  if (typeof title !== 'string' || !title.trim()) return html;
  const escaped = title.replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  return html.replace(/(<div class="sidebar-links"[^>]*>\s*<div class="site-info">\s*<div class="site-name">)[^<]*(<\/div>)/g,
    (_, start, end) => start + escaped + end);
});
