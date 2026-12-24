// Run with: node data.test.js
const assert = require('node:assert');
require('./data.js');
const D = globalThis.JobData, today = new Date(2026, 11, 24);
const csv = '\uFEFFDate Applied,Company,Role,Platform,Location,Status,Response / Notes,Platform Group,Status Group\r\n' +
  'Before 28 Sep 2026,"Acme, Inc","Owner ""A""",LinkedIn (via X),Dubai,Interviewing,"line one\nline two",LinkedIn,Interviewing\r\n' +
  '2026-12-20,Beta,PM,LinkedIn,,Applied - awaiting response,,LinkedIn,x\r\n2026-12-10,Gamma,PM,LinkedIn,,Applied - awaiting response,,,\r\n' +
  '2026-12-01,Delta,PM,Web,,Applied - acknowledged,,,\r\n2026-12-01,Eps,PM,Web,,Not selected,,,\r\n2026-12-01,Zed,PM,Web,,Banana,,,\r\n';
const r = D.load(csv, today), j = r.jobs;
assert.equal(j.length, 6);
assert.equal(j[0].company, 'Acme, Inc'); assert.equal(j[0].role, 'Owner "A"'); assert.equal(j[0].date, null);
assert.deepEqual(j.map(x => x.group), ['interview', 'waiting', 'waiting', 'ack', 'closed', 'waiting']);
assert.deepEqual(j.map(x => x.overdue), [false, false, true, false, false, true]);
assert.equal(r.unknown, 1); assert.equal(r.undated, 1);
assert.equal(D.parseDate('05/10/2026').getMonth(), 9);
assert.equal(D.parseDate('05/10/2026', true).getMonth(), 4);
assert.equal(D.parseDate('5-Oct-26').getDate(), 5);
assert.equal(D.parseDate('31/02/2026'), null);
assert.throws(() => D.load('a,b\n1,2'), /header/);
assert.equal(D.groupStatus('Offer declined'), 'closed');
const big = Array.from({ length: 55 }, (_, i) => ({ id: i, date: new Date(2026, 9, 5), group: 'waiting' }));
assert.deepEqual(D.makeWaves(big).map(w => w.jobs.length), [28, 27]);
const s = D.load(D.sampleCSV(today), today).jobs, w = D.makeWaves(s);
assert.equal(w.flatMap(x => x.jobs).length, s.length);
console.log('ok', w.map(x => x.name + ': ' + x.jobs.length), D.stats(s));
