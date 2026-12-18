'use strict';
const fs = require('node:fs'), path = require('node:path');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { read, hash, ok, within, version } = require('./content');
const owns = (obj, key) => Object.hasOwn(obj, key);
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const homeKey = 'Home';
const quote = JSON.stringify;

function navName(value) {
  ok(typeof value === 'string' && value.length <= 48, '请输入不超过 48 字的菜单名称');
  const name = value.trim();
  ok(name && !/[<>\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u.test(name)
    && !/^\d+$/u.test(name) && !(name in Object.prototype) && name !== '__proto__',
    '菜单名称不能使用纯数字或包含特殊控制字符');
  return name;
}
function navIcon(value) {
  ok(typeof value === 'string' && value.length <= 96
    && (!value || /^fa(?:-[a-z0-9]+)*(?: fa(?:-[a-z0-9]+)*)*$/u.test(value)),
    '请选择图标，或输入有效的 Font Awesome 类名');
  return value;
}
function navLink(value) {
  ok(typeof value === 'string' && value.length > 0 && value.length <= 1024
    && !/[\s<>"'\x00-\x1f\x7f\\]/u.test(value) && !/%(?![0-9a-f]{2})/iu.test(value),
    '请选择跳转目标，或输入 / 开头的站内路径或 HTTPS 链接');
  if (/^\/(?!\/)/u.test(value)) {
    const routes = value.split(/[?#]/u, 1)[0].split('/');
    ok(routes.every(part => {
      let decoded;
      try { decoded = decodeURIComponent(part); } catch { return false; }
      return decoded !== '.' && decoded !== '..' && !/[\/\\\x00-\x1f\x7f]/u.test(decoded);
    }), '站内路径不能使用相对目录、斜杠编码或控制字符');
    return value;
  }
  let parsed;
  try { parsed = new URL(value); } catch {}
  ok(/^https:\/\/[^/]/u.test(value) && parsed && parsed.protocol === 'https:'
    && !!parsed.hostname && !parsed.username && !parsed.password,
    '外部地址必须是 HTTPS 链接且不能包含用户名或密码');
  return value;
}
function readRows(links) {
  ok(record(links) && owns(links, homeKey), '未找到原生首页导航，未修改主题配置');
  return Object.entries(links).map(([name, value], i) => {
    ok(record(value) && Object.keys(value).every(k => ['icon', 'path', 'submenus'].includes(k))
      && (!owns(value, 'icon') || typeof value.icon === 'string')
      && (!owns(value, 'path') || typeof value.path === 'string'), '发现无法安全编辑的导航配置');
    const { submenus } = value;
    ok(!owns(value, 'submenus') || (record(submenus) && Object.keys(submenus).length > 0
      && !owns(value, 'path') && Object.values(submenus).every(link => typeof link === 'string')),
      '导航下拉菜单格式不受支持，未修改主题配置');
    ok(name !== homeKey || (!submenus && value.path === '/'), '原生首页导航指向异常，未修改主题配置');
    return {
      id: 'top-' + i, name, icon: value.icon ?? '', link: value.path ?? '',
      children: Object.entries(submenus || {}).map(([label, link], j) => ({ id: 'sub-' + i + '-' + j, name: label, link }))
    };
  });
}
function normalizedRows(rows) {
  ok(Array.isArray(rows) && rows.length > 0 && rows.length <= 28, '最多支持 28 个一级菜单（含首页）');
  const unique = new Set();
  const addUnique = (name, set) => {
    const key = name.normalize('NFKC').toLowerCase();
    ok(!set.has(key), '菜单名称重复：' + name);
    set.add(key);
  };
  return rows.map((row, i) => {
    ok(record(row) && Array.isArray(row.children) && row.children.length <= 24, '每个下拉菜单最多支持 24 个子项');
    const name = navName(row.name);
    addUnique(name, unique);
    const icon = navIcon(row.icon ?? '');
    if (i === 0) {
      ok(name === homeKey && row.link === '/' && !row.children.length, '首页固定为第一项并指向 /');
    } else {
      ok(!['home', '首页'].includes(name.normalize('NFKC').toLowerCase()), '「首页」是保留的内置菜单');
    }
    if (!row.children.length) return { name, icon, link: navLink(row.link), children: [] };
    ok(!row.link, '下拉菜单自身不设链接，请在子菜单里设置跳转目标');
    const subNames = new Set();
    return {
      name, icon, link: '',
      children: row.children.map(child => {
        ok(record(child), '子菜单格式不正确');
        const name = navName(child.name);
        addUnique(name, subNames);
        return { name, link: navLink(child.link) };
      })
    };
  });
}
function patchLinks(source, lines) {
  const nl = source.includes('\r\n') ? '\r\n' : '\n';
  const original = source.split(/\r?\n/u);
  const first = original.findIndex(line => /^navbar:[ \t]*(?:#.*)?$/u.test(line));
  ok(first >= 0, '未找到主题导航配置');
  const sectionEnd = original.findIndex((line, i) => i > first && /^[^ \t#]/u.test(line));
  const last = sectionEnd < 0 ? original.length : sectionEnd;
  const start = original.findIndex((line, i) => i > first && i < last && /^  links:[ \t]*(?:#.*)?$/u.test(line));
  ok(start >= 0, '未找到可安全写入的顶部菜单');
  let end = start + 1;
  while (end < last && (!original[end].trim() || /^\s*#/u.test(original[end]) || /^ {4}\S/u.test(original[end]) || /^ {5,}\S/u.test(original[end]))) end++;
  while (end > start + 1 && (!original[end - 1].trim() || /^\s*#/u.test(original[end - 1]))) end--;
  original.splice(start + 1, end - start - 1, ...lines);
  return original.join(nl);
}
function openNavManager(site) {
  const yaml = createRequire(path.join(site.root, 'package.json'))('js-yaml');
  const config = within(site.root, '_config.redefine.yml');
  const load = source => yaml.load(source, { schema: yaml.JSON_SCHEMA });
  function get() {
    const source = read(config), tree = load(source), links = tree?.navbar?.links;
    return { source, tree, links, rev: hash(source), rows: readRows(links) };
  }
  function publicData(data) { return { rev: data.rev, rows: data.rows }; }
  function save(data) {
    const now = get();
    ok(data?.rev === now.rev, '主题配置已被其他操作修改，请刷新后再编辑');
    const rows = normalizedRows(data.rows);
    const previous = now.rows.map(({ name, icon, link, children }) => ({
      name, icon, link, children: children.map(({ name, link }) => ({ name, link }))
    }));
    if (JSON.stringify(rows) === JSON.stringify(previous)) return publicData(now);
    const candidateLinks = Object.fromEntries(rows.map(row => {
      const before = owns(now.links, row.name) ? now.links[row.name] : null;
      const icon = row.icon || (!before || owns(before, 'icon') ? '' : undefined);
      const item = row.children.length ? {} : { path: row.link };
      if (icon !== undefined) item.icon = icon;
      if (row.children.length) item.submenus = Object.fromEntries(row.children.map(child => [child.name, child.link]));
      return [row.name, item];
    }));
    const output = [];
    for (const [name, item] of Object.entries(candidateLinks)) {
      output.push('    ' + quote(name) + ':');
      if (item.path !== undefined) output.push('      path: ' + quote(item.path));
      if (item.icon !== undefined) output.push('      icon: ' + quote(item.icon));
      if (item.submenus) {
        output.push('      submenus:');
        for (const [label, link] of Object.entries(item.submenus)) output.push('        ' + quote(label) + ': ' + quote(link));
      }
    }
    const source = patchLinks(now.source, output), tree = load(source), links = tree?.navbar?.links;
    ok(JSON.stringify(links) === JSON.stringify(candidateLinks), '写入结果与菜单顺序不一致，未修改配置');
    now.tree.navbar.links = null; tree.navbar.links = null;
    ok(JSON.stringify(now.tree) === JSON.stringify(tree), '发现菜单之外的配置变化，未写入');
    const tmp = config + '.studio-' + randomUUID() + '.tmp';
    try {
      fs.writeFileSync(tmp, source, { flag: 'wx' });
      ok(version(config) === now.rev, '主题配置已变更，未写入');
      fs.renameSync(tmp, config);
    } finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
    return { rev: hash(source), rows: readRows(links) };
  }
  return { read: () => publicData(get()), save };
}
module.exports = { openNavManager };
