// Public data only. The game account stays on the publisher's machine.
const DragonCatalog = (() => {
  const ranks = ['', 'Common', 'Rare', 'Super Rare', 'Ultra Rare'];
  const zhRanks = ['', '寻常', '罕见', '超级罕见', '无比罕见'];
  const stages = ['Baby', 'Juvenile', 'Adult', 'Epic'];
  const cdn = 'https://cdn-content-https-s8.akamaized.net/dragon/images/items/thumbnails/';
  const alternateBaby = new Set([141088, 142012, 142016, 142017]);
  const prefix = 'window.DSC_DATA = ';

  function parse(text) {
    const source = text.trim();
    if (!source.startsWith(prefix) || !source.endsWith(';')) throw Error('Invalid snapshot');
    return JSON.parse(source.slice(prefix.length, -1));
  }

  function art(id, stage, alternate = false) {
    const numbered = stage === 1 ? alternate !== alternateBaby.has(id) : true;
    return cdn + 'thumb' + id + (numbered ? '-' + stage : '') + '.png';
  }

  function validate(data, previous = []) {
    if (data?.schema !== 1 || !Array.isArray(data.rows) || data.rows.length < 3160 ||
        !Number.isSafeInteger(data.updated) || !/^[a-f0-9]{16}$/.test(data.revision) ||
        !data.labels || !data.icons || !data.components?.black || !data.components?.pink ||
        !data.components.champion || !data.components.zodiac) throw Error('Incomplete catalog');
    const typeList = list => Array.isArray(list) && list.length > 0 && list.length <= 8 &&
      new Set(list).size === list.length && list.every(t => typeof t === 'string' &&
        Object.hasOwn(data.labels, t) && typeof data.labels[t] === 'string' && data.labels[t].length);
    if (!Object.values(data.components).every(typeList)) throw Error('Invalid components');
    const seen = new Set();
    const named = new Set();
    for (const row of data.rows) {
      if (!Number.isSafeInteger(row.id) || row.id <= 0 || seen.has(row.id) ||
          typeof row.name !== 'string' || !row.name || typeof row.zh !== 'string' || !row.zh ||
          !Number.isInteger(row.rarity) || !ranks[row.rarity] || !Number.isSafeInteger(row.date) || row.date < 0 ||
          row.date > data.updated || !Number.isSafeInteger(row.seconds) || row.seconds < 0 ||
          !typeList(row.types) || ![1, 2].includes(row.board ?? 1) ||
          (row.level !== undefined && (!Number.isInteger(row.level) || row.level < 0)) ||
          (row.exclusive && !row.rules)) throw Error('Invalid catalog row');
      if (row.rules !== undefined) {
        if (!Array.isArray(row.rules) || row.rules.length < 2) throw Error('Incomplete recipe');
        for (const spec of row.rules) {
          if (Number.isSafeInteger(spec)) named.add(spec);
          else if (!typeList(spec)) throw Error('Invalid recipe');
        }
      }
      seen.add(row.id);
    }
    for (const id of named) if (!seen.has(id)) throw Error('Missing named parent');
    if (previous.some(d => !seen.has(d.gameId ?? d.id))) throw Error('Missing existing dragons');
  }

  function unpack(data, previous = []) {
    validate(data, previous);
    return data.rows.map(row => {
      const elements = row.types.map(t => data.labels[t]);
      const forms = {};
      stages.forEach((stage, i) => {
        if (row.stages && !row.stages.includes(String(i + 1))) return;
        forms[stage] = row.slug ? 'game_forms/' + row.slug + '__' + row.id + '__' + (i + 1) + '.png'
          : art(row.id, i + 1);
      });
      return {
        gameId: row.id, name: row.name, title: row.name, nameZh: row.zh, elements,
        elementImages: elements.map(e => data.icons[e] || ''),
        rarity: ranks[row.rarity], rarityZh: zhRanks[row.rarity], forms,
        source: row.wiki ? 'https://dragon-story.fandom.com/wiki/' + row.wiki : '',
        seconds: row.seconds, release: row.date, definition: row,
      };
    });
  }

  function breedingStatus(row, updated) {
    if (!row?.rank || row.unavailable || (row.end && row.end <= updated)) return 'off';
    // flags=12 also occurs on historical recipes. Keep those visible separately.
    return row.flags === 8 ? 'normal' : 'uncertain';
  }

  function duration(seconds) {
    if (!seconds) return '未提供';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const rest = seconds % 60;
    return [hours && hours + '小时', minutes && minutes + '分', rest && rest + '秒'].filter(Boolean).join('');
  }

  // Preserve catalog order within each exact set, including ticket order.
  function exactIndex(dragons) {
    const key = types => types.slice().sort().join('/');
    const index = new Map();
    for (const d of dragons) {
      const k = key(d.definition.types);
      if (!index.has(k)) index.set(k, []);
      index.get(k).push(d);
    }
    return types => types.length ? index.get(key(types)) || [] : dragons;
  }

  function day(seconds) {
    if (!seconds) return '';
    return new Date((seconds + 28800) * 1000).toISOString().slice(0, 10).replaceAll('-', '.');
  }

  async function check(current, previous, background = false) {
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(background ? './snapshot.js' : './snapshot.js?check=' + Date.now(), {
        cache: background ? 'no-cache' : 'no-store', credentials: 'omit', signal: controller.signal,
      });
      if (!response.ok) throw Error('Fetch failed');
      const data = parse(await response.text());
      if (data.revision === current.revision) return null;
      if (data.updated < current.updated) throw Error('Stale mirror');
      const dragons = unpack(data, previous);
      return { data, dragons };
    } finally {
      clearTimeout(deadline);
    }
  }

  return { parse, validate, unpack, check, breedingStatus, duration, day, art, stages, exactIndex };
})();

if (typeof module !== 'undefined') module.exports = DragonCatalog;
