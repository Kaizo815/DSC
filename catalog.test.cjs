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
  assert.throws(() => catalog.validate(bad({date:-1})));
  for (const origins of [undefined, 'Tournament', [''], ['Unknown'], ['X','X'], ['Essence']]) {
    assert.throws(() => catalog.validate(bad({origins,essence:undefined})));
  }
  assert.throws(() => catalog.validate(bad({origins:[],essence:1200})));
  assert.throws(() => catalog.validate({...data,habitats:data.habitats.slice(1)},rows,data.habitats));
  assert.throws(() => catalog.validate({...data,habitats:[{...data.habitats[0],capacity:0}]}));
  assert.throws(() => catalog.validate({...data,habitats:[{...data.habitats[0],base:99999999}]}));
  assert.throws(() => catalog.validate(bad({types:['blue','blue']})));
  assert.throws(() => catalog.validate(bad({rules:[99999999,['green']]})));
  assert.throws(() => catalog.validate(bad({rules:[['blue']]})));
  assert.throws(() => catalog.validate({...data,components:{...data.components,pink:[]}}));
});

test('filter on any selected source, keeping unlabelled dragons in the full list', () => {
  const counts=catalog.originCounts(rows);
  assert.ok(!counts.has('Unknown') && counts.has('Dragon Tales'));
  const plain={definition:{origins:[]}};
  assert.ok(catalog.matchesOrigins(plain,[]));
  assert.ok(!catalog.matchesOrigins(plain,['Tournament']));
  const moons=rows.filter(d=>d.gameId>=142068 && d.gameId<=142079);
  assert.equal(moons.length,12);
  assert.ok(moons.every(d=>catalog.matchesOrigins(d,['Tournament','Prize Tickets'])));
  assert.ok(!moons.some(d=>catalog.matchesOrigins(d,['Ticket Temple'])));
  for (const list of [rows,tickets]) {
    const subset=catalog.originCounts(list);
    for (const source of ['Dragon Tales','Spell Shop','Ticket Temple','Essence']) {
      assert.equal(subset.get(source)||0,list.filter(d=>catalog.matchesOrigins(d,[source])).length);
    }
  }
});

test('all previews precede recent releases, including with a filtered list', () => {
  const asOf=data.updated;
  const upcoming=d=>catalog.pending(d.definition,asOf);
  const fixture=[100,-1,1,-2].map((delta,i)=>({gameId:i+1,release:asOf+delta,definition:{date:asOf+delta}}));
  assert.deepEqual(ids(fixture.sort(catalog.releaseOrder(asOf))),[3,1,2,4]);
  assert.deepEqual(ids(fixture.sort(catalog.releaseOrder(asOf+100))),[1,3,2,4]);
  for (const list of [rows,catalog.habitats(data)]) {
    for (const selection of [list,list.filter(d=>d.definition.types.includes('green'))]) {
      const sorted=selection.slice().sort(catalog.releaseOrder(asOf));
      const n=selection.filter(upcoming).length;
      assert.ok(sorted.slice(0,n).every(upcoming));
      assert.ok(sorted.slice(n).every(d=>!upcoming(d)));
      assert.ok(sorted.slice(1,n).every((d,i)=>d.release>=sorted[i].release));
    }
  }
});

test('habitats retain distinct capacities, upgrades and their own exact index', () => {
  const homes=catalog.habitats(data);
  const byId=new Map(homes.map(h=>[h.gameId,h]));
  assert.equal(byId.get(4001).definition.capacity,2);
  assert.ok(byId.get(4001).image.endsWith('/thumb4001.png'));
  assert.equal(byId.get(4020).definition.base,4002);
  assert.ok(!byId.has(4101) && !byId.has(4027));
  assert.notEqual(byId.get(4037).definition.storage,byId.get(4062).definition.storage);
  const exact=catalog.exactIndex(homes);
  assert.equal(exact([]).length,homes.length);
  assert.ok(exact(['red']).includes(byId.get(4001)));
  assert.ok(exact(['white','rainbow','holiday']).includes(byId.get(76000)));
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
