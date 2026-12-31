/* practice-guides.js から、AI照合用のサーバー側基準データを作る。
   使い方: node tools/build-practice-criteria.js
   出力: api/practice-criteria.php （クライアントからは読まない） */
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var root = path.join(__dirname, '..');

function loadGuides(rel, globalName) {
  var src = fs.readFileSync(path.join(root, rel), 'utf8');
  var sandbox = { window: {} };
  vm.runInNewContext(src, sandbox, { filename: rel });
  var guides = sandbox.window[globalName];
  if (!guides) throw new Error('missing ' + globalName);
  return guides;
}

function phpString(s) {
  return "'" + String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
}

function phpArray(value, indent) {
  indent = indent || 0;
  var pad = new Array(indent + 1).join('  ');
  var padIn = pad + '  ';
  if (Array.isArray(value)) {
    if (!value.length) return 'array()';
    return 'array(\n' + value.map(function (v) {
      return padIn + phpArray(v, indent + 1);
    }).join(',\n') + '\n' + pad + ')';
  }
  if (value && typeof value === 'object') {
    var keys = Object.keys(value);
    if (!keys.length) return 'array()';
    return 'array(\n' + keys.map(function (k) {
      return padIn + phpString(k) + ' => ' + phpArray(value[k], indent + 1);
    }).join(',\n') + '\n' + pad + ')';
  }
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return phpString(value);
}

function square(guide, courseName) {
  var items = Array.isArray(guide.items) ? guide.items.map(String) : [];
  var steps = Array.isArray(guide.steps) ? guide.steps.map(String) : [];
  return {
    courseName: courseName,
    qid: String(guide.qid || ''),
    title: String(guide.title || ''),
    goal: String(guide.goal || ''),
    items: items,
    steps: steps
  };
}

function collect(guides, courseName) {
  var out = {};
  var ids = [];
  'ABCDEFGH'.split('').forEach(function (a) {
    for (var n = 1; n <= 8; n++) ids.push(a + n);
  });
  ids.forEach(function (id) {
    if (!guides[id]) throw new Error(courseName + ' missing ' + id);
    out[id] = square(guides[id], courseName);
  });
  return out;
}

var data = {
  agent64: collect(loadGuides('stages/agent64/data/practice-guides.js', 'AGENT64_PRACTICE_GUIDES'), 'エージェント編64'),
  pc64: collect(loadGuides('stages/pc64/data/practice-guides.js', 'PC64_PRACTICE_GUIDES'), 'PCスキル64')
};

var php = "<?php\n"
  + "/* 自動生成。手で直さない。再生成: node tools/build-practice-criteria.js\n"
  + "   エージェント編64 / PCスキル64 の全128マス。AI照合の基準はここだけを使う。 */\n"
  + "function pc_criteria_all() {\n"
  + "  return " + phpArray(data, 1) + ";\n"
  + "}\n";

fs.writeFileSync(path.join(root, 'api/practice-criteria.php'), php);
console.log('wrote api/practice-criteria.php agent64=' + Object.keys(data.agent64).length + ' pc64=' + Object.keys(data.pc64).length);
