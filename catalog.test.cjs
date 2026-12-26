const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = name => fs.readFileSync(__dirname + '/' + name, 'utf8');
const catalog = vm.runInNewContext(source('catalog.js') + '\nDragonCatalog;');
const data = catalog.parse(source('snapshot.js'));
const rows = catalog.unpack(data);
const byName = new Map(rows.map(d => [d.name, d]));
const ticketNames = vm.runInNewContext(source('ticket-dragons.js') + '\nwindow.TICKET_DRAGON_NAMES;', {window:{}});
const tickets = Array.from(ticketNames, name => byName.get(name));
const ids = list => Array.from(list, d => d.gameId);

test('every exact combination matches a full scan in both catalog orders', () => {
  assert.ok(tickets.length && tickets.every(Boolean));
  for (const list of [rows, tickets]) {
    const find = catalog.exactIndex(list);
    const keys = new Map();
    for (const d of list) {
      const types = d.definition.types;
      keys.set([...types].sort().join('/'), [...types].reverse());
    }
    for (const types of keys.values()) {
      const expected = list.filter(d => d.definition.types.length === types.length &&
        types.every(key => d.definition.types.includes(key)));
      assert.deepEqual(ids(find(types)), ids(expected));
    }
    assert.deepEqual(ids(find([])), ids(list));
    assert.deepEqual(ids(find(['no_such_type'])), []);
  }
});

test('reject partial or malformed data before replacing the catalog', () => {
  const bad = patch => ({...data, rows:[{...data.rows[0], ...patch}, ...data.rows.slice(1)]});
  assert.throws(() => catalog.parse('window.DSC_DATA = run();'));
  assert.throws(() => catalog.validate({...data, rows:data.rows.slice(1)}, rows));
  assert.throws(() => catalog.validate(bad({id:data.rows[1].id})));
  assert.throws(() => catalog.validate(bad({date:data.updated+1})));
  assert.throws(() => catalog.validate(bad({types:['blue','blue']})));
  assert.throws(() => catalog.validate(bad({rules:[99999999,['green']]})));
  assert.throws(() => catalog.validate(bad({rules:[['blue']]})));
  assert.throws(() => catalog.validate({...data,components:{...data.components,pink:[]}}));
});

test('hatch times, archived stages and CDN naming', () => {
  assert.equal(catalog.duration(0), '未提供');
  assert.equal(catalog.duration(10), '10秒');
  assert.equal(catalog.duration(3661), '1小时1分1秒');
  assert.equal(catalog.duration(169200), '47小时');
  assert.ok(rows.find(d=>d.gameId===1057).forms.Epic.endsWith('__1057__4.png'));
  assert.ok(rows.find(d=>d.gameId===141088).forms.Baby.endsWith('thumb141088-1.png'));
  assert.ok(rows.find(d=>d.gameId===142045).forms.Baby.endsWith('thumb142045.png'));
  assert.equal(Object.keys(rows.find(d=>d.gameId===2090).forms).length, 1);
});
