const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const createBreeder = require('./breeding.js');
const data = JSON.parse(fs.readFileSync(__dirname + '/snapshot.js', 'utf8').trim().slice('window.DSC_DATA = '.length, -1));
const rows = new Map(data.rows.map(row => [row.id, row]));
const engine = createBreeder(data);
const results = (a, b, level) => engine.pairResult(a, b, level).normal;
const recipes = (a, b) => engine.reference(a, b).map(row => row.id);
const regular = row => row.flags === 8 && !row.end;
const sorted = list => list.slice().sort((a, b) => a - b);

test('current data and explicit exclusions', () => {
  assert.equal(rows.size, data.rows.length);
  for (const row of rows.values()) {
    if (row.date > data.updated && !row.slug) {
      assert.ok(!engine.parentIds.has(row.id));
      assert.equal(engine.status(row),'off');
    }
    if (!row.rank || row.unavailable) assert.equal(engine.status(row), 'off');
    if (row.rules) for (const r of row.rules) if (Number.isInteger(r)) assert.ok(rows.has(r));
  }
  assert.equal(engine.status(rows.get(133086)), 'off');
  assert.equal(engine.status(rows.get(142045)), 'off');
  assert.equal(rows.get(142045).seconds, 64800);
  assert.throws(() => results(2022, 1001));
  assert.deepEqual(engine.recommend(142045), []);
});

test('one unbroken color is not enough for all single-color children', () => {
  const redBlue = results(1001, 1003);
  assert.ok(redBlue.includes(1035) && redBlue.includes(1005));
  assert.ok(!redBlue.includes(1001) && !redBlue.includes(1003));
  assert.ok(!redBlue.includes(133086));
  assert.ok(results(1003, 1005).includes(1079));
  assert.ok(results(1005, 1004).includes(2031));
  assert.ok(results(1001, 1001).includes(1001));
  assert.ok(results(1001, 1006).includes(1001));
});

test('Olympus, Minerva and diamond-only cases from the breeding guide', () => {
  assert.deepEqual(sorted(results(131027, 1036)), [1057, 107034]);
  assert.deepEqual(sorted(results(107034, 1036)), [1057, 107034]);
  assert.ok(results(131027, 1006).includes(103032));
  assert.deepEqual(results(103032, 1036), [103032]);
  assert.deepEqual(results(103032, 1001), [103032]);
  assert.ok(results(1006, 1006).includes(1006));
  assert.ok(results(1006, 1006).includes(1023));
  assert.ok(results(1019, 1013).includes(1023));
  assert.ok(!results(1019, 1004).includes(1023));
  assert.ok(results(1008, 1012).every(id => id !== 1006));
  assert.ok(results(1009, 1011).includes(1006));
  assert.ok(!results(1079, 1070).includes(1006));
  assert.ok(!results(2020, 1002).includes(1006));
});

test('level gates, fixed parents, arctic rules, symmetric results', () => {
  assert.ok(!results(1001, 1036, 14).includes(105020));
  assert.ok(results(1001, 1036, 15).includes(105020));
  assert.ok(results(1001, 1036).includes(142034));
  assert.ok(recipes(110027, 110028).includes(110029));
  assert.ok(!recipes(1001, 1036).includes(105098));
  assert.ok(recipes(105096, 105097).includes(105098));
  assert.ok(results(2007, 1037).includes(2008));
  assert.ok(!results(1001, 1003).includes(2008));
  assert.ok(recipes(1005, 1038).includes(2007));
  for (const [a, b] of [[1004, 1019], [1070, 1079], [107034, 1036], [1019, 1013], [110027, 110028]]) {
    const list = results(a, b);
    assert.deepEqual(list, results(b, a));
    assert.equal(new Set(list).size, list.length);
    assert.ok(list.every(id => rows.get(id).seconds > 0));
  }
});

test('one split per source, mutually exclusive alternatives and no recursive split', () => {
  const fixture = {updated: data.updated, components: data.components, rows: [
    ['black','red'], ['green'], ['dark'], ['black','green'], ['purple','green'],
    ['black','blue'], ['blue','green'], ['black','purple'], ['black'], ['black','blue','purple'],
    ['valentine','red','green'], ['red','green'], ['black','red','green'],
  ].map((types, i) => ({id: i + 1, types, seconds: 600, flags: 8, rarity: 1, rank: 'common_1'}))};
  const calc = createBreeder(fixture);
  const a = calc.pairResult(1, 2).normal;
  assert.ok(a.includes(4) && a.includes(5) && a.includes(7) && a.includes(13));
  assert.ok(!a.includes(6) && !a.includes(8) && !a.includes(10));
  const b = calc.pairResult(3, 2).normal;
  assert.ok(b.includes(4) && b.includes(12) && !b.includes(7) && !b.includes(5));
  assert.ok(calc.pairResult(1, 9).normal.includes(10));
  assert.deepEqual(calc.pairResult(11, 2), {...calc.pairResult(12, 2), aId: 11});
});

test('recommended pairs obey selected parents, omit the target and contain every result', () => {
  const allowed = new Set([1006, 1036, 1057, 131027, 107034, 1001, 103032, 1003, 1005, 1019, 1013]);
  for (const target of [1057, 1023, 107034, 103032, 1079]) {
    const plans = engine.recommend(target, {allowed});
    assert.ok(plans.length > 0);
    for (const plan of plans) {
      assert.ok(plan.aId !== target && plan.bId !== target);
      assert.ok(allowed.has(plan.aId) && allowed.has(plan.bId));
      assert.ok(plan.normal.includes(target));
      assert.deepEqual(sorted(plan.normal),
        sorted(engine.reference(plan.aId, plan.bId).filter(regular).map(row => row.id)));
    }
  }
  assert.deepEqual(engine.recommend(1057, {allowed:new Set()}), []);
  assert.deepEqual(engine.recommend(105020, {level:14}), []);
});

test('only the matched target joins the visible list, without changing regular results or scores', () => {
  const targets = engine.children.filter(row => !regular(row));
  assert.ok(targets.some(row => row.end));
  for (const row of targets) {
    const plans = engine.recommend(row.id);
    assert.ok(plans.length, row.name);
    for (const plan of plans) {
      const raw = engine.reference(plan.aId,plan.bId);
      assert.ok(raw.some(r => r.id === row.id));
      const ids = raw.filter(regular).map(r => r.id);
      assert.deepEqual(plan.normal,ids);
      assert.deepEqual(plan.outcomes,[row.id,...ids]);
      assert.deepEqual(engine.pairResult(plan.aId,plan.bId,15,row.id).outcomes,plan.outcomes);
      assert.deepEqual(engine.pairResult(plan.aId,plan.bId).outcomes,ids);
      assert.deepEqual(engine.pairResult(plan.aId,plan.bId).normal,ids);
      assert.equal(plan.score[0],ids.length);
    }
  }
});

test('Neo Capricorn survives a pair link and swaps, while wrong or expired targets stay out', () => {
  const target=111012;
  const fixture=end=>createBreeder({...data,rows:data.rows.map(row=>row.id===target
    ? {...row,flags:8,rank:'ultra_1',end,unavailable:false,rules:[['black'],['green']]} : row)});
  const active=fixture(data.updated+1);
  const plans=active.recommend(target,{limit:10});
  assert.equal(plans.length,10);
  for (const {aId,bId,outcomes,normal} of plans) {
    assert.deepEqual(outcomes,[target,...normal]);
    assert.deepEqual(active.pairResult(bId,aId,15,target).outcomes,outcomes);
  }
  const first=active.pairResult(1002,1079,15,target);
  assert.equal(first.outcomes[0],target);
  assert.equal(active.pairResult(1001,1001,15,target).target,null);
  assert.equal(fixture(data.updated).pairResult(1002,1079,15,target).target,null);
  assert.equal(active.pairResult(1001,1036,14,105020).target,null);
  const regularTarget=active.pairResult(1001,1003,15,1035);
  assert.equal(regularTarget.outcomes[0],1035);
  assert.equal(regularTarget.outcomes.length,regularTarget.normal.length);
});

test('successive pages preserve order across ties, filters and the final short page', () => {
  for (const [target,options] of [[101022,{}],[1006,{}],[105098,{}],[1079,{level:14,
    allowed:new Set([1001,1002,1003,1004,1005,1006,1009,1011,1013,1019,1023,1036,1037,1038,1070,1079])}]]) {
    const expected=engine.recommend(target,{...options,limit:31});
    const seen=[];
    do {
      const page=engine.recommend(target,{...options,limit:11,after:seen.at(-1)?.score});
      assert.deepEqual(page,expected.slice(seen.length,seen.length+11));
      seen.push(...page.slice(0,10));
      if (page.length<=10) break;
    } while (seen.length<30);
    assert.deepEqual(seen,expected.slice(0,30));
  }
});

test('double Diamond can match Capricorn without adding it to the regular offspring list', () => {
  // Keep the limited-time case active even when the live snapshot moves past the event.
  const active=createBreeder({...data,rows:data.rows.map(row=>row.id===101022
    ? {...row,flags:8,rank:'rare_2',end:data.updated+1,unavailable:false} : row)});
  const allowed=new Set([1006]);
  const [p]=active.recommend(101022,{allowed});
  assert.deepEqual([p.aId,p.bId],[1006,1006]);
  assert.deepEqual(p.normal,active.pairResult(1006,1006).normal);
  assert.ok(!p.normal.includes(101022));
  assert.deepEqual(active.recommend(101022,{allowed,after:p.score}),[]);
  assert.deepEqual(active.recommend(1006,{allowed}),[]);
});

test('pruning preserves all ties and IDs, even when changing levels on the same engine', () => {
  const allowed = new Set([1001,1002,1003,1004,1005,1006,1009,1011,1013,1019,1023,1036,1037,1038,
    1070,1079,103032,131027,107034,2020,2021,2007,2003,2008,105096,105097]);
  // With a limit above the number of possible pairs, the score cutoff never fires.
  for (const target of [1006,1023,1057,107034,103032,105020,2007,101095,105098,142034,101022,113024]) {
    for (const level of [15,14,15]) {
      const all = engine.recommend(target, {allowed,level,limit:1000});
      const top = engine.recommend(target, {allowed,level,limit:5});
      assert.deepEqual(top, all.slice(0,5));
      for (const p of top) {
        const {normal} = engine.pairResult(p.left.at(-1), p.right.at(-1), level);
        assert.deepEqual(p.normal,normal);
      }
    }
  }
});
