'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');

test('missing chart library stops initialization and presents an explicit unavailable state', () => {
  const start = html.indexOf('let chartReady=false;');
  const end = html.indexOf('function exchangeFor', start);
  assert.notEqual(start, -1, 'chart readiness state must exist');
  assert.notEqual(end, -1, 'chart initialization block must be delimited');
  const initialization = html.slice(start, end);
  const chartNode = { textContent: '' };
  const sourceNode = { textContent: '' };
  let disabledControls = 0;
  const sandbox = {
    window: {},
    chart: null, series: null, emaSeries: null, volSeries: null,
    $: id => id === 'chart' ? chartNode : sourceNode,
    status: (ok, label) => { sandbox.statusState = { ok, label }; },
    document: {
      querySelectorAll: () => ({
        forEach: callback => callback({ disabled: false })
      })
    }
  };
  vm.runInNewContext(initialization + '\nresult = init();', sandbox);
  assert.equal(sandbox.result, false);
  assert.equal(chartNode.textContent, 'Chart engine failed to load. Reload the page to retry.');
  assert.equal(sourceNode.textContent, 'CHART ENGINE UNAVAILABLE');
  assert.deepEqual(sandbox.statusState, { ok: false, label: 'CHART ENGINE UNAVAILABLE' });
});

test('crypto chart loading checks engine readiness before requesting candle data', () => {
  const loadStart = html.indexOf('async function load(){');
  const loadEnd = html.indexOf('function renderMetrics()', loadStart);
  assert.notEqual(loadStart, -1);
  assert.notEqual(loadEnd, -1);
  const loadSource = html.slice(loadStart, loadEnd);
  assert.match(loadSource, /if\(market==='crypto'\)requireChartEngine\(\);/);
  assert.match(loadSource, /requireChartEngine\(\);setChartMode\('crypto'\);/);
});

test('chart data and indicator updates require initialized series handles', () => {
  assert.match(html, /function requireChartEngine\(\)\{if\(!chartReady\|\|!series\|\|!emaSeries\|\|!volSeries\)throw Error\(/);
  assert.match(html, /async function revealChart\(data,emaData,volumeData,sequence\)\{requireChartEngine\(\);/);
  assert.match(html, /function updateIndicatorSeries\(\)\{if\(!bars\.length\)return;requireChartEngine\(\);/);
});
