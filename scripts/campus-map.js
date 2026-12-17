'use strict';

// Keep work files outside Hexo's source_dir. Only these reviewed web assets
// can become routes (including when GitHub Actions calls hexo generate).
const fs = require('node:fs');
const path = require('node:path');
const files = [
  'explore.css',
  'explore-data.js',
  'explore.js',
  'vendor/d3-7.9.0.min.js',
  'vendor/D3-LICENSE.txt'
];
const sceneMarker = '<!-- CAMPUS_MAP_SCENE -->';

hexo.extend.generator.register('campus-map', () => {
  const project = fs.realpathSync(path.join(hexo.base_dir, 'campus-map'));
  if (fs.existsSync(path.join(hexo.source_dir, 'campus-map'))) {
    throw new Error('[campus-map] Move any old source/campus-map copy out of Hexo source; edit root campus-map/ instead.');
  }

  function read(relative, encoding) {
    const resolved = fs.realpathSync(path.join(project, relative));
    const within = path.relative(project, resolved);
    if (!within || path.relative(path.join(project, relative), resolved) || !fs.statSync(resolved).isFile()) {
      throw new Error('[campus-map] Unexpected source file or link: ' + relative);
    }
    return fs.readFileSync(resolved, encoding);
  }

  const template = read('src/index.html', 'utf8');
  if (template.split(sceneMarker).length !== 2) {
    throw new Error('[campus-map] src/index.html must include exactly one scene marker.');
  }

  // SVG remains standalone for Illustrator/Inkscape. The browser-only DOM
  // hooks are inserted here and never mixed into the editable asset.
  const source = read('src/scene.svg', 'utf8').replace(/^\uFEFF?\s*(?:<\?xml[^?]*\?>\s*)?/, '').trimEnd();
  if (!/^<svg(?=\s|>)/.test(source) || !source.endsWith('</svg>')) {
    throw new Error('[campus-map] Expected a standalone SVG in src/scene.svg.');
  }
  if (!/\bviewBox="0 0 2048 2048"/.test(source.slice(0, source.indexOf('>')))) {
    throw new Error('[campus-map] Keep the 2048×2048 viewBox so existing search anchors still line up.');
  }
  const scene = source
    .replace(/^<svg/, '<svg id="campusScene" aria-hidden="true" preserveAspectRatio="none"')
    .replace(/<\/svg>$/, '<g id="sceneZones"></g><g id="sceneSelection"></g></svg>');

  return [
    { path: 'campus-map/index.html', data: template.replace(sceneMarker, () => scene) },
    ...files.map(relative => ({ path: 'campus-map/' + relative, data: read('assets/' + relative) }))
  ];
});
