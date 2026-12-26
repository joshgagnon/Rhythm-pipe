import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, summary, visits } from '../tools/stats.js';

const cell = (report) => `"${JSON.stringify(report).replace(/"/g, '""')}"`;
const visit = (more) => ({ v: 1, id: 'a', player: 'p', build: 'Playtest 1, abc', secs: 10, end: 'left', runs: 1, fps: 60, slow: 1, worst: 40, lost: 0, errors: [], device: { os: 'Android 15', browser: 'Chrome 140' }, levels: [], ...more });
const level = (more) => ({ world: 'snow', done: true, secs: 90, far: 100, score: 1000, landed: 9, bails: 1, timed: 10, perfects: 5, frames: 5400, picks: ['gun>hang>zone'], ...more });

test('only the newest report of each visit counts', () => {
  const csv = `Timestamp,Report\r\n1,${cell(visit({ secs: 10 }))}\r\n2,${cell(visit({ secs: 50, end: 'cut off', levels: [level({ done: false, far: 40 })] }))}\r\n3,${cell(visit({ id: 'b', build: 'Playtest 2' }))}\r\n`;
  const found = visits(parseCsv(csv), 'Playtest 1');
  assert.deepEqual(found.map((v) => [v.id, v.secs]), [['a', 50]]);
  const text = summary(found);
  assert.match(text, /likely crashes\): 1 of 1\n  Android 15, Chrome 140: snow, 40% through/);
  assert.match(text, /gun: 100% of 1/);
});

test('junk sent to the form is ignored', () => {
  const junk = ['{', '{"v":1}', '{"v":1,"id":"x","levels":7,"errors":[null,3],"device":null,"player":"\\u001b[2J"}', 'hello, "you"'];
  const text = summary(visits([junk]));
  assert.match(text, /^1 players, 1 visits/);
  assert.ok(!text.includes('\u001b'));
  assert.equal(summary([]), 'No reports found.');
});
