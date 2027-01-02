/* Pure breeding rules. The catalog is authoritative for identities, parent
   eligibility, times, boards, type components, explicit recipes and limits.
   Unpublished server weights are intentionally not estimated. */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory;
  else root.createBreeder = factory;
})(typeof self === 'undefined' ? this : self, function createBreeder(data) {
  'use strict';
  const DIAMOND = 1006, INFINITY = 1023, OLYMPUS = 103032;
  const colors = row => row.types.includes('valentine') ? row.types.filter(t => t !== 'valentine') : row.types;
  const board = row => row.board || 1;
  const byId = new Map(data.rows.map(row => [row.id, row]));
  const catalog = typeof DragonCatalog === 'undefined' ? require('./catalog.js') : DragonCatalog;
  const pending = row => catalog.pending(row, data.asOf ?? data.updated);
  const parents = data.rows.filter(row => !pending(row) && !row.noParent && colors(row).length);
  const parentIds = new Set(parents.map(x => x.id));
  const status = row => row && pending(row) ? 'off' : catalog.breedingStatus(row, data.updated);

  const children = data.rows.filter(row => status(row) !== 'off');
  // A recipe can be queried as a target without belonging to the regular offspring pool.
  const isOffspring = row => status(row) === 'normal' && !row.end;
  const named = new Set(children.flatMap(row => (row.rules || []).filter(Number.isInteger)));
  const difficulty = row => (status(row) === 'normal' ? 0 : 20) + row.rarity * 2 + row.types.length;
  const preferred = (a, b) => difficulty(a) - difficulty(b) || a.id - b.id;
  const byTime = (a, b) => (a.seconds || Infinity) - (b.seconds || Infinity) || a.id - b.id;

  // A composite contributes its original color OR its first-generation parts.
  // Keep the choices separate even if two different parents carry it.
  function variants(types) {
    let list = [new Set()];
    for (const t of types) {
      const split = data.components[t];
      const next = [];
      for (const mask of list) {
        next.push(new Set([...mask, t]));
        if (split) next.push(new Set([...mask, ...split]));
      }
      list = next;
    }
    return list;
  }

  function profile(row) {
    const raw = colors(row);
    const options = variants(raw);
    return { row, raw: new Set(raw), options, possible: new Set(options.flatMap(s => [...s])) };
  }
  const profiles = new Map();
  function getProfile(id) {
    if (!parentIds.has(id)) throw Error('请选择可作为亲本的龙。');
    if (!profiles.has(id)) profiles.set(id, profile(byId.get(id)));
    return profiles.get(id);
  }

  const matches = (parent, spec) => Number.isInteger(spec) ? parent.row.id === spec
    : spec.every(t => parent.raw.has(t));
  function recipe(a, b, requirements) {
    if (!requirements) return false;
    if (requirements.length === 2) {
      const [x, y] = requirements;
      return (matches(a, x) && matches(b, y)) || (matches(a, y) && matches(b, x));
    }
    // Rainbow recipes list three or four independent component groups.
    return requirements.every(r => matches(a, r) || matches(b, r)) &&
      requirements.some(r => matches(a, r)) && requirements.some(r => matches(b, r));
  }

  function pairContext(a, b, level) {
    const raw = new Set([...a.raw, ...b.raw]);
    const arctic = board(a.row) === 2 || board(b.row) === 2;
    const mixed = board(a.row) !== board(b.row);
    const ordinary = !mixed || (board(a.row) === 1 ? a : b).raw.has('diamond');
    return { a, b, raw, level, ordinary, board: arctic ? 2 : 1,
      diamondOnly: raw.size === 1 && raw.has('diamond') };
  }

  function qualifies(child, pair) {
    const { a, b, raw, level, ordinary, diamondOnly } = pair;
    if (level < (child.level || 0)) return false;
    const explicit = recipe(a, b, child.rules);
    if (child.id === INFINITY && a.raw.has('diamond') && b.raw.has('diamond') && pair.board === 1) return true;
    if (explicit && (board(child) === pair.board || board(child) === 2)) return true;
    if (child.exclusive || !ordinary || board(child) !== pair.board) return false;
    if (child.id === DIAMOND) return diamondOnly || raw.size >= 4;
    const need = colors(child);
    if (!need.length) return false;
    if (need.length === 1) {
      if (diamondOnly) return true;
      return raw.size <= (raw.has('diamond') ? 2 : 1) &&
        (a.possible.has(need[0]) || b.possible.has(need[0]));
    }
    if (!need.every(t => a.possible.has(t) || b.possible.has(t))) return false;
    return a.options.some(aSet => b.options.some(bSet =>
      need.every(t => aSet.has(t) || bSet.has(t))));
  }

  function olympusFallback(ctx) {
    return ctx.board === 1 && ctx.raw.size === 2 && ctx.raw.has('olympus') &&
      (ctx.raw.has('white') || ctx.raw.has('red')) && status(byId.get(OLYMPUS)) !== 'off';
  }

  function reference(aId, bId, level = 15) {
    const ctx = pairContext(getProfile(aId), getProfile(bId), level);
    const list = children.filter(row => qualifies(row, ctx));
    // The documented fallback occurs only when no regular result exists.
    if (!list.length && olympusFallback(ctx)) list.push(byId.get(OLYMPUS));
    return list.sort(byTime);
  }

  // Group only interchangeable parents. Named recipes must retain the exact ID.
  const byRepresentative = (a, b) => preferred(a[0], b[0]);
  function groupParents(rows, target) {
    const buckets = new Map();
    for (const row of rows) {
      if (row.id === target) continue;
      const key = named.has(row.id) ? '#' + row.id : board(row) + ':' + colors(row).slice().sort().join('/');
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(row);
    }
    const result = Array.from(buckets.values(), rows => rows.sort(preferred));
    return result.sort(byRepresentative);
  }

  // Changing target only affects one bucket of the complete library.
  let allFamilies;
  const familyOf = new Map();
  function groups(target, allowed) {
    if (allowed) {
      const subset = [];
      for (const id of allowed) if (parentIds.has(id)) subset.push(byId.get(id));
      return groupParents(subset, target);
    }
    if (!allFamilies) {
      allFamilies = groupParents(parents);
      allFamilies.forEach((family,i) => family.forEach(row => familyOf.set(row.id, i)));
    }
    const index = familyOf.get(target);
    if (index === undefined) return allFamilies;
    const result = allFamilies.slice();
    const family = result[index];
    if (family.length === 1) result.splice(index, 1);
    else {
      result[index] = family.filter(row => row.id !== target);
      if (family[0].id === target) result.sort(byRepresentative);
    }
    return result;
  }

  // Keep the regular pool used by ranking separate from the visible list.
  function withTarget(plan, target) {
    const outcomes = target ? [target, ...plan.normal.filter(id => id !== target)] : plan.normal;
    return { ...plan, target, outcomes };
  }

  function pairResult(aId, bId, level = 15, target = null) {
    const list = reference(aId, bId, level);
    const normal = list.filter(isOffspring).map(x => x.id);
    // Saved pairs and shared links can outlive a recipe or a level change.
    const match = target && list.some(row => row.id === target) ? target : null;
    return withTarget({ aId, bId, normal }, match);
  }

  function ranking(a, b, childIds, target) {
    const others = childIds.filter(id => id !== target);
    const times = others.map(id => byId.get(id).seconds || Infinity);
    return [others.length, Math.max(0, ...times), times.reduce((a, b) => a + b, 0),
      difficulty(a) + difficulty(b) + (a.id === b.id ? 12 : 0), a.id, b.id];
  }
  function compare(a, b) {
    for (let i = 0; i < a.score.length; ++i) if (a.score[i] !== b.score[i]) return a.score[i] - b.score[i];
    return 0;
  }
  // A plan has to contain the target, so compare only pairs that can
  // satisfy one of its recipes. Each side is a disjunction of color choices,
  // not a union of colors that cannot coexist within one parent.
  const supplies = (p, need) => need.every(t => p.possible.has(t)) &&
    (need.length === 1 || p.options.some(option => need.every(t => option.has(t))));
  const small = p => p.raw.size === 1 || (p.raw.size === 2 && p.raw.has('diamond'));
  function joins(row) {
    const choices = [], any = () => true;
    const both = (one, other = one) => choices.push([one, other]);
    const raw = spec => p => matches(p, spec);
    if (row.rules?.length === 2) both(raw(row.rules[0]), raw(row.rules[1]));
    if (row.rules?.length > 2) both(p => row.rules.some(spec => matches(p, spec)));
    if (row.id === INFINITY) both(raw(['diamond']));
    if (!row.exclusive) {
      const need = colors(row);
      if (row.id === DIAMOND) both(any);
      else if (need.length === 1) {
        both(small);
        if (row.id === OLYMPUS) both(p => p.raw.size <= 2 && p.raw.has('olympus'), p => p.raw.size <= 2);
      } else if (need.length) {
        // Canonical orientation: the first required color comes from the left.
        // For unusually long future lists the general predicate remains exact.
        if (need.length > 4) both(any);
        else for (let mask = 1; mask < 1 << need.length; mask += 2) {
          const left = need.filter((_, n) => mask & (1 << n));
          const right = need.filter((_, n) => !(mask & (1 << n)));
          both(p => supplies(p, left), right.length ? p => supplies(p, right) : any);
        }
      }
    }
    return choices;
  }

  // A guaranteed subset of the regular offspring for main-island pairs.
  // A bit denotes a child, so satisfying several rules never counts it twice.
  // Slot 0: a parent supplies every required color. Slots 1/2, 3/4, 5/6:
  // complementary parts of a two- or three-color set. Slots 7/8: raw recipe.
  // More complex cases always pass through the full predicate below.
  const normalPool = children.filter(isOffspring).sort(byTime);
  const targetOnly = children.filter(row => !isOffspring(row));
  const stride = 9;
  const wordCount = Math.ceil(normalPool.length / 32);
  let requirements;
  function compileRequirements() {
    const index = new Map(), frequency = new Map();
    for (const row of normalPool) for (const t of row.types) {
      frequency.set(t, (frequency.get(t) || 0) + 1);
    }
    normalPool.forEach((row, i) => {
      const add = (slot, need) => {
        const key = Number.isInteger(need) ? need :
          need.reduce((x, y) => frequency.get(x) <= frequency.get(y) ? x : y);
        if (!index.has(key)) index.set(key, []);
        index.get(key).push({need, level:row.level || 0, raw:slot >= 7, own:slot === 0,
          offset:(i >>> 5) * stride + slot, bit:1 << (i & 31)});
      };
      if (row.rules?.length === 2) {
        add(7, row.rules[0]);
        add(8, row.rules[1]);
      }
      const need = colors(row);
      if (board(row) !== 1 || row.exclusive || row.id === DIAMOND || need.length < 2) return;
      add(0, need);
      if (need.length === 2) {
        add(1, [need[0]]);
        add(2, [need[1]]);
      } else if (need.length === 3) {
        need.forEach((t, j) => {
          add(1 + 2 * j, [t]);
          add(2 + 2 * j, need.filter(x => x !== t));
        });
      }
    });
    return index;
  }

  function minimum(p, level) {
    if (p.boundLevel === level) return p.bound;
    if (!requirements) requirements = compileRequirements();
    const bits = p.bits ||= new Uint32Array(stride * wordCount);
    bits.fill(0);
    let count = 0;
    const include = key => {
      const rules = requirements.get(key);
      if (!rules) return;
      for (const rule of rules) {
        if (level < rule.level) continue;
        if (rule.raw ? !matches(p, rule.need) : rule.need.length > 1 && !supplies(p, rule.need)) continue;
        bits[rule.offset] |= rule.bit;
        if (rule.own) count++;
      }
    };
    for (const t of p.possible) include(t);
    include(p.row.id);
    p.boundLevel = level;
    return p.bound = count;
  }

  function exceeds(a, b, limit) {
    let count = 0;
    for (let i = 0; i < a.length; i += stride) {
      let word = a[i] | b[i];
      for (let j = i + 1; j < i + stride; j += 2) {
        word |= (a[j] & b[j+1]) | (b[j] & a[j+1]);
      }
      // Population count in one 32-bit word.
      word -= (word >>> 1) & 0x55555555;
      word = (word & 0x33333333) + ((word >>> 2) & 0x33333333);
      count += (((word + (word >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
      if (count > limit) return true;
    }
    return false;
  }

  // Only a strictly worse count is safe to discard. Score all ties fully.
  function contender(ctx, maxNormal) {
    const normal = [];
    for (const child of normalPool) if (qualifies(child, ctx)) {
      if (normal.push(child.id) > maxNormal) return null;
    }
    // Preserve the original fallback rule: hiding a recipe cannot create a new match.
    if (!normal.length && olympusFallback(ctx) && isOffspring(byId.get(OLYMPUS)) &&
        !targetOnly.some(child => qualifies(child, ctx))) normal.push(OLYMPUS);
    return {normal};
  }

  function recommend(target, { level = 15, allowed = null, limit = 5, after = null } = {}) {
    const row = byId.get(target);
    if (limit <= 0 || status(row) === 'off' || (row.level || 0) > level) return [];
    const families = groups(target, allowed);
    const candidates = [];
    for (let index = 0; index < families.length; ++index) {
      const first = families[index][0];
      if (board(row) === 1 && board(first) !== 1) continue;
      const p = getProfile(first.id);
      candidates.push({index, p, bound:board(row) === 1 ? minimum(p, level) : 0});
    }
    candidates.sort((a,b) => a.bound - b.bound || a.index - b.index);
    const best = [], visited = new Set();
    const normalTarget = isOffspring(row) ? 1 : 0;
    let maxNormal = Infinity;
    for (const [left, right] of joins(row)) {
      const xs = candidates.filter(x => x.bound <= maxNormal && left(x.p));
      if (!xs.length) continue;
      const ys = left === right ? xs : candidates.filter(y => y.bound <= maxNormal && right(y.p));
      for (let li = 0; li < xs.length; ++li) {
        const x = xs[li];
        if (x.bound > maxNormal) break;
        for (let ri = xs === ys ? li : 0; ri < ys.length; ++ri) {
          const y = ys[ri];
          if (y.bound > maxNormal) break;
          if (board(row) === 1 && maxNormal < Infinity && exceeds(x.p.bits, y.p.bits, maxNormal)) continue;
          const i = Math.min(x.index, y.index), j = Math.max(x.index, y.index);
          const key = i * families.length + j;
          if (visited.has(key)) continue;
          visited.add(key);
          const ctx = pairContext(x.p, y.p, level);
          if (!qualifies(row, ctx) && !(target === OLYMPUS && olympusFallback(ctx))) continue;
          const result = contender(ctx, maxNormal);
          if (!result || (normalTarget && !result.normal.includes(target))) continue;
          const a = families[i][0];
          const b = families[j][i === j && families[j].length > 1 ? 1 : 0];
          const score = ranking(a, b, result.normal, target);
          // Both parent IDs break ties, so a page can resume after this exact combination.
          if (after && compare({score}, {score:after}) <= 0) continue;
          if (best.length === limit && compare({score}, best[limit-1]) >= 0) continue;
          best.push({aId:a.id, bId:b.id, ...result, score, left:families[i].map(r=>r.id), right:families[j].map(r=>r.id)});
          best.sort(compare);
          if (best.length > limit) best.pop();
          if (best.length === limit) {
            maxNormal = best[limit-1].score[0] + normalTarget;
          }
        }
      }
    }
    return best.map(plan => withTarget(plan, target));
  }

  return { status, parents, parentIds, children, pairResult, recommend, reference };
});
