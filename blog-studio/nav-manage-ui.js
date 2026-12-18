'use strict';
(() => {
  const targets = [
    ['/archives/', '文章归档'], ['/categories/', '文章分类'], ['/tags/', '文章标签'],
    ['/gallery/', '相册'], ['/bookmarks/', '书签'], ['/about/', '关于我'], ['/campus-map/', '交大活点地图']
  ];
  const glyphs = [
    ['', '不显示图标'], ['fa-solid fa-house', '首页'], ['fa-solid fa-book-open', '文章'],
    ['fa-solid fa-toolbox', '工具箱'], ['fa-regular fa-images', '相册'],
    ['fa-solid fa-bookmark', '书签'], ['fa-solid fa-user', '关于我'],
    ['fa-solid fa-folder-open', '分类'], ['fa-solid fa-tags', '标签'], ['fa-solid fa-box-archive', '归档'],
    ['fa-solid fa-map-location-dot', '地图'], ['fa-solid fa-music', '音乐'], ['fa-solid fa-link', '链接']
  ];

  function node(tag, text, cls) {
    const n = document.createElement(tag);
    if (text != null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  }
  function button(text, fn, cls = 'btn', aria) {
    const b = node('button', text, cls);
    b.type = 'button';
    b.addEventListener('click', fn);
    if (aria) b.setAttribute('aria-label', aria);
    return b;
  }
  function field(text, control, cls) {
    const f = node('label', null, 'manage-field' + (cls ? ' ' + cls : ''));
    f.append(node('span', text), control);
    return f;
  }
  function input(value, placeholder, fn, max = 48) {
    const n = node('input');
    n.type = 'text';
    n.value = value;
    n.placeholder = placeholder;
    n.maxLength = max;
    n.autocomplete = 'off';
    n.addEventListener('input', () => fn(n.value));
    return n;
  }
  function choices(options, value) {
    const n = node('select');
    for (const [key, text] of options) {
      const opt = node('option', text);
      opt.value = key;
      n.append(opt);
    }
    n.value = value;
    return n;
  }
  function picker(label, value, options, placeholder, update, max) {
    const custom = '\u0001custom';
    const exists = options.some(([v]) => v === value);
    const select = choices([...options, [custom, '自定义…']], exists ? value : custom);
    const wrap = node('div', null, 'manage-field-pair');
    const manual = input(exists ? '' : value, placeholder, update, max);
    manual.setAttribute('aria-label', label + '（自定义）');
    const control = field(label, select);
    manual.hidden = exists;
    wrap.append(control, manual);
    select.addEventListener('change', () => {
      manual.hidden = select.value !== custom;
      if (select.value !== custom) { update(select.value); return; }
      update(manual.value);
      manual.focus();
    });
    return wrap;
  }

  async function mount({ root, api, dirty, notify }) {
    root.classList.add('nav-manage');
    let state = await api('nav-menu'), saving = false, changed = false, counter = 0;
    let editing = null, lastSaved = false;
    const modeMemory = new WeakMap();
    const uid = () => 'new-' + ++counter;
    const emptySub = (link = '', name = '') => ({ id: uid(), name, link });
    const save = button('保存到博客项目', persist, 'btn primary');
    const add = button('＋ 一级菜单', () => {
      if (saving) return;
      const row = { id: uid(), name: '', icon: '', link: '', children: [] };
      state.rows.push(row); editing = row.id; mark(); render();
      list.querySelector('[data-current] input')?.focus();
    });
    const status = node('span', null, 'nav-save-status');
    status.setAttribute('role', 'status');
    status.tabIndex = -1;
    const toolbar = node('div', null, 'bar nav-save-bar');
    const actions = node('div', null, 'bar buttons');
    actions.append(add, save);
    toolbar.append(status, actions);
    const heading = node('div', null, 'bar viewHeader');
    const intro = node('div');
    intro.append(node('div', '站点外观', 'eyebrow'), node('h1', '顶部菜单'),
      node('p', '设置网站顶部显示的入口和下拉菜单。网站继续使用 Redefine 原生导航样式。', 'muted'));
    heading.append(intro);
    const panel = node('div', null, 'surface manage-panel');
    const help = node('p', '「首页」固定在首位。保存会修改博客项目的配置，不会自动上线。', 'muted manage-help');
    const body = node('ol', null, 'manage-list nav-manage-list');
    const list = body;
    panel.append(help, body);
    root.replaceChildren(heading, toolbar, panel);
    list.addEventListener('focusin', ({ target }) => {
      requestAnimationFrame(() => {
        if (target !== document.activeElement || !target.isConnected) return;
        const ceiling = toolbar.getBoundingClientRect().bottom + 8;
        const { top } = target.getBoundingClientRect();
        if (top < ceiling) window.scrollBy({ top: top - ceiling, behavior: 'instant' });
      });
    });

    function syncControls() {
      const label = saving ? '正在保存…' : changed ? '未保存' : lastSaved ? '已保存到项目' : '无未保存更改';
      if (status.textContent !== label) status.textContent = label;
      status.dataset.state = saving ? 'saving' : changed ? 'dirty' : 'clean';
      save.disabled = saving || !changed;
      add.disabled = saving || state.rows.length >= 28;
    }

    function mark() {
      changed = true;
      syncControls();
      dirty(true);
    }
    function move(rows, i, offset) {
      [rows[i], rows[i + offset]] = [rows[i + offset], rows[i]];
      mark(); render();
    }
    function order(rows, i, first = 0) {
      const g = node('div', null, 'bar manage-row-actions');
      const up = button('↑', () => move(rows, i, -1), 'btn manage-icon-btn', '向上移动');
      const down = button('↓', () => move(rows, i, 1), 'btn manage-icon-btn', '向下移动');
      up.disabled = saving || i <= first;
      down.disabled = saving || i >= rows.length - 1;
      g.append(up, down);
      return g;
    }
    function linkPicker(row) {
      return picker('跳转目标', row.link, [['', '请选择页面'], ...targets], '/站内路径/ 或 https://…',
        val => { row.link = val; mark(); }, 1024);
    }
    function render() {
      syncControls();
      list.replaceChildren();
      for (const [i, row] of state.rows.entries()) {
        const isHome = row.name === 'Home' && i === 0;
        const current = editing === row.id;
        const li = node('li', null, 'manage-item nav-manage-item');
        if (current) li.dataset.current = 'true';
        const header = node('div', null, 'manage-item-head');
        const title = node('div', null, 'manage-item-title');
        title.append(node('strong', isHome ? '首页' : row.name.trim() || '新菜单'),
          node('span', isHome ? '固定入口' : row.children.length ? row.children.length + ' 个子菜单' :
            targets.find(([link]) => row.link === link)?.[1] || row.link || '未选择跳转目标', 'muted'));
        const rowButtons = isHome ? node('div', null, 'bar manage-row-actions') : order(state.rows, i, 1);
        const toggle = button(current ? '收起' : '编辑', () => {
          editing = current ? null : row.id;
          render();
          list.children[i]?.querySelector('[aria-expanded]')?.focus();
        });
        toggle.setAttribute('aria-expanded', String(current));
        toggle.disabled = saving;
        rowButtons.append(toggle);
        header.append(title, rowButtons);
        li.append(header);
        if (current) {
          const details = node('div', null, 'manage-item-edit');
          const fields = node('div', null, 'manage-form-grid');
          if (!isHome) fields.append(field('菜单名称', input(row.name, '例：日常记录', val => {
            row.name = val; title.firstChild.textContent = val.trim() || '新菜单'; mark();
          })));
          fields.append(picker('图标', row.icon, glyphs, '例：fa-solid fa-camera',
            val => { row.icon = val; mark(); }, 96));
          if (!isHome) {
            const mode = choices([['single', '直接跳转'], ['group', '显示下拉菜单']], row.children.length ? 'group' : 'single');
            mode.className = 'manage-mode';
            mode.addEventListener('change', () => {
              const memory = modeMemory.get(row) || {};
              if (mode.value === 'group') {
                memory.link = row.link;
                row.children = memory.children?.length ? memory.children : [emptySub(row.link, row.link ? row.name : '')];
                row.link = '';
              } else {
                memory.children = row.children;
                row.link = memory.link ?? row.children[0]?.link ?? '';
                row.children = [];
              }
              modeMemory.set(row, memory);
              mark(); render();
              list.querySelector('[data-current] .manage-mode')?.focus();
            });
            fields.append(field('点击方式', mode));
            if (!row.children.length) fields.append(linkPicker(row));
          }
          details.append(fields);
          if (row.children.length) {
            const subs = node('div', null, 'manage-children');
            const bar = node('div', null, 'bar manage-children-head');
            const addSub = button('＋ 子菜单', () => {
              row.children.push(emptySub()); mark(); render();
              list.querySelector('[data-current] .manage-children li:last-child input')?.focus();
            });
            addSub.disabled = saving || row.children.length >= 24;
            bar.append(node('strong', '下拉菜单'), addSub);
            const ol = node('ol', null, 'manage-list');
            row.children.forEach((child, j) => {
              const sub = node('li', null, 'manage-child-row');
              const controls = order(row.children, j);
              controls.append(button('移除', () => {
                row.children.splice(j, 1);
                if (!row.children.length) row.link = '';
                mark(); render();
              }, 'btn manage-remove'));
              sub.append(field('子菜单名称', input(child.name, '例：相册', val => { child.name = val; mark(); })),
                linkPicker(child), controls);
              ol.append(sub);
            });
            subs.append(bar, ol);
            details.append(subs);
          }
          if (!isHome) details.append(button('移除此一级菜单', () => {
            state.rows.splice(i, 1); editing = null; mark(); render();
          }, 'btn manage-remove'));
          li.append(details);
        }
        list.append(li);
      }
      if (saving) list.querySelectorAll('button,input,select').forEach(n => { n.disabled = true; });
    }

    async function persist() {
      if (saving || !changed) return;
      saving = true;
      const before = state.rows.findIndex(row => row.id === editing);
      syncControls();
      list.inert = true;
      try {
        state = await api('save-nav-menu', state);
        editing = state.rows[before]?.id ?? null;
        changed = false;
        lastSaved = true;
        dirty(false);
        notify('顶部菜单已保存到博客项目');
      } catch (err) {
        notify(err?.message || '顶部菜单保存失败', true);
      } finally {
        saving = false;
        list.inert = false;
        render();
        (changed ? save : status).focus({ preventScroll: true });
      }
    }
    render();
  }
  window.studioNavManager = { mount };
})();
