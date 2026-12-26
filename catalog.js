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
        !data.components?.black || !data.components?.pink) throw Error('Incomplete catalog');
    const seen = new Set();
    for (const row of data.rows) {
      if (!Number.isSafeInteger(row.id) || row.id <= 0 || seen.has(row.id) ||
          typeof row.name !== 'string' || !row.name || typeof row.zh !== 'string' || !row.zh ||
          !ranks[row.rarity] || !Number.isSafeInteger(row.date) ||
          row.date > data.updated || !Number.isSafeInteger(row.seconds) || row.seconds < 0 ||
          !Array.isArray(row.types) || !row.types.length || new Set(row.types).size !== row.types.length ||
          row.types.some(key => !Object.hasOwn(data.labels, key))) throw Error('Invalid catalog row');
      seen.add(row.id);
    }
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

  function duration(seconds) {
    if (!seconds) return '未提供';
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor(seconds / 60) % 60;
    const rest = seconds % 60;
    return [hours && hours + '小时', minutes && minutes + '分', rest && rest + '秒'].filter(Boolean).join('');
  }

  function day(seconds) {
    if (!seconds) return '';
    return new Date((seconds + 28800) * 1000).toISOString().slice(0, 10).replaceAll('-', '.');
  }

  function imageFallback(image, dragon, stage) {
    // A few releases use "-1" for the first stage. Never substitute another stage.
    const options = [];
    if (dragon.definition.slug) options.push(art(dragon.gameId, stage));
    if (stage === 1) options.push(art(dragon.gameId, stage, true));
    image.referrerPolicy = 'no-referrer';
    image.onerror = () => {
      if (options.length) {
        image.src = options.shift();
        return;
      }
      image.onerror = null;
      const missing = document.createElement('span');
      missing.className = 'missing';
      missing.textContent = '暂无图片';
      image.replaceWith(missing);
    };
  }

  async function check(current, previous) {
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch('./snapshot.js?check=' + Date.now(), {
        cache: 'no-store', credentials: 'omit', signal: controller.signal,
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

  return { parse, validate, unpack, check, duration, day, imageFallback, stages };
})();
