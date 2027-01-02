import { useState } from 'react';
import Button from 'antd/es/button';
import Modal from 'antd/es/modal';
import Segmented from 'antd/es/segmented';
import { ClockCircleOutlined, ExportOutlined, ArrowRightOutlined } from '@ant-design/icons';
import { FavActions } from './library.jsx';

export const title = (d, lang) => lang === 'zh' ? d.nameZh : d.name;
export const rarity = (d, lang) => lang === 'zh' ? d.rarityZh : d.rarity;
export const stages = DragonCatalog.stages;
export const duration = DragonCatalog.duration;
export const day = DragonCatalog.day;
export const stageName = (n, lang) => lang === 'zh' ? ['幼体','少年','成年','史诗'][n] : stages[n];
const labelsZh = {red:'红',green:'绿',yellow:'黄',blue:'蓝',purple:'紫',pink:'粉',white:'白',black:'黑',
  diamond:'钻石',olympus:'奥林匹斯',valentine:'情人节',champion:'冠军',zodiac:'星座',dark:'暗黑',music:'音乐',
  apocalypse:'末世',holiday:'节日',tropic:'热带',world:'世界',shine:'光辉',arcane:'奥术',beast:'野兽',stone:'石头',
  blossom:'花朵',flower:'花卉',gemstone:'宝石',mythic:'神话',cosmic:'宇宙',fey:'仙灵',fairytale:'童话',
  metal:'金属',elemental:'元素',egypt:'埃及',soccer:'足球',gold:'黄金',royal:'皇室',rainbow:'彩虹',
  dino:'恐龙',iceage:'冰河时代',blizzard:'暴雪',abominable:'雪怪',tarot:'塔罗',spooky:'幽灵',
  giantmountain:'巨山',membership:'会员',specialresourceproducer9010:'食物',specialresourceproducer12007:'地图',
  specialresourceproducer12009:'原石',specialresourceproducer12010:'大理石钥匙',
  specialresourceproducer14048:'炸弹',specialresourceproducer14049:'炸药'};
const aliases = {1006:'原钻 钻龙',1023:'恒龙 无限龙',1019:'巫师龙 法师龙',1036:'白龙',1003:'蓝龙',
  1001:'红龙',1004:'黄龙',1002:'绿龙',1005:'紫龙',107034:'奥钻',1057:'白钻',103032:'奥龙'};
export function elementName(key, lang, data) {
  const name = data.labels[key];
  return lang === 'zh' ? labelsZh[key] || name : name.charAt(0).toUpperCase()+name.slice(1);
}
export const nameQuery = text => text.trim().toLowerCase().replace(/([a-z])\s*龙$/, '$1 dragon');
export function nameRank(d, query) {
  const [en, zh] = d.search.split('\n');
  if (en===query || zh===query || en===query+' dragon') return 0;
  return en.startsWith(query) || zh.startsWith(query) ? 1 : 2;
}
export function catalogModel(snapshot, list) {
  const data = {...snapshot, asOf:Math.max(snapshot.updated, Math.floor(Date.now()/1000))};
  const all = list || DragonCatalog.unpack(data);
  const names = new Map(), byId = new Map();
  for (const d of all) {
    d.search = [d.name, d.nameZh, aliases[d.gameId]].filter(Boolean).join('\n').toLowerCase();
    byId.set(d.gameId,d);
    names.set(d.name,d);
  }
  const tickets = window.TICKET_DRAGON_NAMES.map((n,i) => {
    const d = names.get(n);
    if (!d) throw new Error('Missing ticket dragon');
    d.ticket = i + 1;
    return d;
  });
  const typesFor = rows => [...new Set(rows.flatMap(d => d.definition.types))]
    .sort((a,b) => data.labels[a].localeCompare(data.labels[b],'en'));
  const ranks = new Map(all.map(d=>[d.rarity, d.rarityZh]));
  const status = row => DragonCatalog.breedingStatus(row, data.updated);
  const pending = d => DragonCatalog.pending(d.definition, data.asOf);
  const homes = DragonCatalog.habitats(data);
  const habitats = {data, all:homes, types:typesFor(homes), pending,
    byId:new Map(homes.map(h=>[h.gameId,h])), exactAll:DragonCatalog.exactIndex(homes),
    capacities:[...new Set(homes.map(h=>h.definition.capacity))].sort((a,b)=>a-b)};
  return { data, all, tickets, byId, types:typesFor(all), ranks, status, habitats, pending,
    origins:DragonCatalog.originCounts(all), ticketOrigins:DragonCatalog.originCounts(tickets),
    exactAll:DragonCatalog.exactIndex(all), exactTickets:DragonCatalog.exactIndex(tickets) };
}

export const originLabels = new Map([
  ['Dragon Tales','Tales'],['Leaderboard','世界赛'],['World Event','社区活动'],
  ['Prize Tickets','转盘奖券'],['Ticket Temple','票券圣殿'],['Spell Shop','法术商店'],
  ['Breeding','繁育'],['Tournament','锦标赛'],['Essence','精华兑换'],
  ['Spin Wheel','幸运转盘'],['Mining','采矿'],['Quest Reward','任务奖励'],
  ['Coin Market','银币购买'],['Trade Tickets','交易票券'],
]);
export function originName(key,lang) {
  if (originLabels.has(key)) return lang==='zh'?originLabels.get(key):key;
  return key.replace(/^“(.+)”龙族传说$/,'$1').replace(/^《?龙族故事：(.+?)》?$/,'$1')
    .replace(/^Dragon Tales: /,'').replace(/(?:排行榜活动|排行榜|世界活动| Leaderboard| World Event)$/,'');
}

export function Origins({d,lang,detail=false}) {
  const {origins,essence}=d.definition;
  if (!origins.length) return null;
  return <div className={'acquisition'+(detail?' acquisition-detail':'')}>
    <span>获取来源</span>
    <div>{origins.map(key=><span key={key} className={['Dragon Tales','Leaderboard','World Event'].includes(key)?'event-kind':undefined}>{originName(key,lang)}
      {key==='Essence' && ' × '+essence.toLocaleString('en-US')}</span>)}</div>
    {detail && <p className="muted">
      {origins.includes('Dragon Tales') && 'Tales 包括章节奖励和活动中需要打造或繁育的龙。'}
      {origins.includes('Leaderboard') && '世界赛（Leaderboard）按积分和排名发放奖励。'}
      {origins.includes('World Event') && '社区活动（World Event）通过收集活动物品解锁奖励。'}
      {origins.includes('Prize Tickets') && '奖券来自幸运转盘，兑换请查看当期法术商店。'}
      {origins.includes('Ticket Temple') && '在票券圣殿使用冒险票券兑换。'}
      来源包含历史记录和预告，实际开放情况以游戏内为准。
    </p>}
  </div>;
}

export function ReleaseDate({d, model, latest=false}) {
  const future = d.release > model.data.asOf;
  if (!d.release || (!future && !latest)) return null;
  const configured = future && (!model.pending(d) || d.release >= Date.UTC(2099,0,1)/1000);
  return <span className={'release-date'+(future?' upcoming':'')}>
    {future ? (configured?'配置日期 ':'预计发布 ') : ''}{day(d.release)}{future?'':' 发布'}
  </span>;
}

export function Elements({d,lang,model,compact=false}) {
  return <span className={'elements' + (compact ? ' compact' : '')}>
    {d.definition.types.map((k,i) => <span className="element" key={k}>
      {d.elementImages[i] && <img alt="" loading="lazy" decoding="async" src={d.elementImages[i]}/>}
      {elementName(k,lang,model.data)}
    </span>)}
  </span>;
}

export function Picture({d,lang,stage,priority=false,className=''}) {
  const [failed, setFailed] = useState(0);
  const order = stage === undefined ? [3,2,1,0] : [stage];
  const options = order.flatMap(i => {
    const first = d.forms[stages[i]];
    if (!first) return [];
    const images = [first];
    if (d.definition.slug) images.push(DragonCatalog.art(d.gameId,i+1));
    if (i===0) images.push(DragonCatalog.art(d.gameId,1,true));
    return images;
  });
  const url = options[failed];
  return url ? <img alt={title(d,lang)+(stage===undefined?'':' · '+stageName(stage,lang))} src={url} className={className}
    referrerPolicy="no-referrer" decoding="async" fetchPriority={priority?'high':'auto'} loading={priority?'eager':'lazy'}
    onError={()=>setFailed(f=>f+1)}/> : <span className={'missing '+className}>暂无图片</span>;
}

export function Portrait({d,lang,initial=3}) {
  const [stage,set] = useState(d.forms[stages[initial]] ? initial : stages.findIndex(n => !!d.forms[n]));
  const options = stages.map((s,i)=>({label:stageName(i,lang),value:i,disabled:!d.forms[s]}));
  return <div className="portrait">
    <div className="hero-art"><Picture d={d} lang={lang} stage={stage} key={d.gameId+'-'+stage} priority/></div>
    <Segmented block value={stage} onChange={set} options={options} aria-label="成长阶段"/>
  </div>;
}

export function TraitLine({d,lang}) {
  return <span className={'rarity rank-'+d.definition.rarity}>{rarity(d, lang)}</span>;
}

export function DragonDetail({detail,close,book,model,goTarget}) {
  const { d, stage } = detail;
  const lang = book.lang, state = model.status(d.definition);
  return <Modal open onCancel={close} footer={null} width={460} centered className="dragon-detail"
    title={<div className="between"><span>{title(d,lang)}</span><FavActions book={book} dragon={d}/></div>}>
    <Portrait d={d} lang={lang} initial={stage}/>
    <div className="between detail-info"><Elements d={d} lang={lang} model={model}/><TraitLine d={d} lang={lang}/></div>
    <Origins d={d} lang={lang} detail/>
    <div className="between detail-info">
      <span><ClockCircleOutlined/> 孵化 {duration(d.seconds)}</span>
      <ReleaseDate d={d} model={model} latest/>
    </div>
    {model.pending(d) ? <p className="muted">尚未到配置日期，暂不参与繁育计算。</p> :
    (state==='off' || d.definition.noParent) && <p className="muted">
      {[state==='off'?'不可繁育':'',d.definition.noParent?'不可用作亲本':''].filter(Boolean).join(' · ')}
    </p>}
    <div className="detail-actions">
      {d.source && <a className="origin" href={d.source} target="_blank" rel="noreferrer">Fandom <ExportOutlined/></a>}
      {!model.pending(d) && <Button type="primary" onClick={()=>{close();goTarget(d.gameId);}}>繁育推荐 <ArrowRightOutlined/></Button>}
    </div>
  </Modal>;
}
