import { useState, useMemo, useEffect, useRef, startTransition } from 'react';
import { createRoot } from 'react-dom/client';
import ConfigProvider from 'antd/es/config-provider';
import Button from 'antd/es/button';
import Empty from 'antd/es/empty';
import Input from 'antd/es/input';
import message from 'antd/es/message';
import Segmented from 'antd/es/segmented';
import Switch from 'antd/es/switch';
import Tag from 'antd/es/tag';
import zhCN from 'antd/es/locale/zh_CN';
import { AppstoreOutlined, BookOutlined, ClusterOutlined, ReloadOutlined, StarOutlined, StarFilled,
  FolderOpenOutlined, SearchOutlined, ClockCircleOutlined, ArrowUpOutlined, ArrowRightOutlined,
  ExportOutlined, PlusOutlined, HomeOutlined } from '@ant-design/icons';
import { useLibrary, FavActions, GroupsDialog } from './library.jsx';
import { Elements, Picture, catalogModel, title, TraitLine, DragonDetail, ReleaseDate, day, duration, stages, stageName, elementName, nameQuery, nameRank, Origins, originName } from './dragon-ui.jsx';
import { HabitatCard, HabitatDetail } from './habitat-ui.jsx';
import { FilterPicker } from './filter-picker.jsx';

const local = location.protocol==='file:';
const cachedStart = !local && !!navigator.serviceWorker?.controller;
const columns = innerWidth >= 1650 ? 4 : innerWidth > 1060 ? 3 : innerWidth > 720 ? 2 : 1;
const firstScreen = columns * Math.max(1,Math.ceil((innerHeight - 260) / 280));

const theme = {
  token: { colorPrimary:'#5943c3', colorText:'#1d243a', colorTextSecondary:'#536079', colorTextPlaceholder:'#69758c',
    colorBorder:'#d9deea', colorBgLayout:'#f5f6fb',colorPrimaryBg:'#f0edff', borderRadius:8,
    fontFamily:'Inter,system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif', controlHeight:36,
    controlHeightLG:42, controlHeightSM:30, fontSize:14, motion:!matchMedia('(prefers-reduced-motion: reduce)').matches },
  components:{ Button:{primaryShadow:'none',defaultShadow:'none'}, Modal:{borderRadiusLG:16},
    Segmented:{trackBg:'#eef0f7',itemSelectedColor:'#4d37ae'}, Popover:{borderRadiusLG:12} },
};
const defaultFilters={search:'',elements:[],exact:true,values:[],origins:[],ticketOrigins:[],latest:false,previews:false};
function readRoute() {
  const [name,first,second,goal] = location.hash.slice(1).split('/');
  if (name==='breed') return {name,target:Number(first)||null};
  if (name==='pair') return {name,a:Number(first)||null,b:Number(second)||null,target:Number(goal)||null};
  if (name==='saved' || name==='habitats') return {name};
  return {name:name==='ticket'?'ticket':'catalog'};
}

function Header({page,book,navigate,model,refresh,busy}) {
  const tabs=[['catalog',<AppstoreOutlined/>,'图鉴','all-catalog-toggle'],['habitats',<HomeOutlined/>,'栖息地','habitat-catalog-toggle'],
    ['ticket',<BookOutlined/>,'票券圣殿','ticket-catalog-toggle'],['breed',<ClusterOutlined/>,'繁育推荐','breeding-toggle']];
  return <header className="site-bar">
    <div className="wrap header-inner">
      <a href="#catalog" className="brand" aria-label="Dracopedia 首页" aria-describedby="catalog-date">
        <h1 lang="en"><img src="dracopedia.svg?v=20270102-origins" alt="Dracopedia" width="180" height="39"/></h1>
        <small id="catalog-date">数据更新 {day(model.data.updated)}</small>
      </a>
      <nav className="nav" aria-label="图鉴栏目">
        {tabs.map(([key,icon,label,id])=><button type="button" key={key} className={'nav-tab'+(page===key?' selected':'')}
          id={id}
          onClick={()=>page===key?window.scrollTo(0,0):navigate(key)} aria-current={page===key?'page':undefined} aria-pressed={page===key}>
          {icon}{label}{key==='ticket' && <small>{model.tickets.length}</small>}
        </button>)}
      </nav>
      <div className="right-nav">
        <Segmented value={book.lang} aria-label="名称语言" options={[{value:'en',label:<span id="lang-en">EN</span>},{value:'zh',label:<span id="lang-zh">中文</span>}]}
          onChange={book.setLang} size="small"/>
        {!local && <Button id="refresh-catalog" aria-label="刷新图鉴" icon={<ReloadOutlined/>} onClick={refresh} loading={busy}><span>刷新图鉴</span></Button>}
      </div>
    </div>
  </header>;
}

function CatalogCard({d,model,book,open,ticket,latest,navigate,priority}) {
  const lang=book.lang, name=title(d,lang), status=model.status(d.definition);
  const off=status==='off';
  return <article className="card" data-id={d.gameId}>
    <div className="card-head">
      <h2><button type="button" onClick={()=>open(d)}>{ticket?d.ticket+'. ':''}{name}</button></h2>
      <FavActions book={book} dragon={d}/>
    </div>
    <div className="card-traits">
      <Elements d={d} model={model} lang={lang}/><TraitLine d={d} lang={lang}/>
    </div>
    <div className="forms">{stages.map((s,i)=><button className="form" type="button" key={s} onClick={()=>open(d,i)}
        aria-label={'放大查看 '+name+' '+stageName(i,lang)}>
        <span><Picture d={d} lang={lang} stage={i} priority={priority}/></span><small>{stageName(i,lang)}</small>
      </button>)}</div>
    <Origins d={d} lang={lang}/>
    <div className="card-foot">
      <span className="incubation" title="孵化时间"><ClockCircleOutlined/>{duration(d.seconds)}</span>
      {d.source && <a className="origin" href={d.source} target="_blank" rel="noreferrer" aria-label={'在 Fandom 查看 '+name}>Fandom <ExportOutlined/></a>}
      {model.pending(d) ? <span className="off-tag">预告</span> : off ? <span className="off-tag">不可繁育</span> : <button type="button" className="quick-breed"
        onClick={()=>navigate('breed',d.gameId)}>繁育推荐 <ArrowRightOutlined/></button>}
    </div>
    <ReleaseDate {...{d,model,latest}}/>
  </article>;
}

function Catalog({model,book,filters,update,limit,setLimit,ticket,habitats,open,navigate}) {
  const {search,elements,values,exact,latest,previews}=filters;
  const originKey=ticket?'ticketOrigins':'origins';
  const origins=filters[originKey];
  const setOrigins=v=>update({[originKey]:v});
  const Card=habitats?HabitatCard:CatalogCard;
  const noun=habitats?'栖息地':'龙', unit=habitats?'个':'条';
  const isFav=book.scope==='fav';
  const dirty=!!(search || elements.length || values.length || origins.length || book.scope!=='all' || (!ticket && previews));
  const {list,upcoming}=useMemo(()=>{
    const keyword=habitats?search.trim().toLowerCase():nameQuery(search);
    const idSearch=habitats && /^\d+$/.test(keyword);
    const rows=exact ? (ticket?model.exactTickets:model.exactAll)(elements)
      : ticket ? model.tickets : model.all;
    const matches=rows.filter(d=>
      (!book.allowed || book.allowed.has(String(d.gameId))) &&
      (!values.length || values.includes(habitats?d.definition.capacity:d.rarity)) &&
      (habitats || DragonCatalog.matchesOrigins(d,origins)) &&
      (exact || elements.every(t=>d.definition.types.includes(t))) &&
      (!keyword || (idSearch ? d.gameId===Number(keyword) : d.search.includes(keyword))));
    const future=matches.filter(model.pending);
    const list=!ticket && previews?future:matches;
    if (!ticket && (latest || previews)) list.sort(DragonCatalog.releaseOrder(model.data.asOf));
    else if (!ticket && keyword) list.sort((a,b)=>nameRank(a,keyword)-nameRank(b,keyword));
    return {list,upcoming:future.length};
  },[ticket,habitats,model,search,elements,values,origins,exact,latest,previews,book.allowed]);
  const clear=()=>{update({search:'',elements:[],values:[],[originKey]:[],previews:false});book.setScope('all');};
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    // Give visible images a head start, then let the browser load nearby rows lazily.
    const timer=setTimeout(()=>startTransition(()=>setReady(true)),120);
    return ()=>clearTimeout(timer);
  },[]);
  const shown=list.slice(0,ready ? limit : Math.min(limit,firstScreen));
  return <section className="catalog">
    <div className={habitats?'tools':'tools dragon-tools'}>
      <Input id="search" value={search} allowClear prefix={<SearchOutlined/>}
        aria-label={habitats?'搜索栖息地':'搜索图鉴'} placeholder={habitats?'搜索栖息地中英文名或编号':'搜索中英文龙名'} onChange={e=>update({search:e.target.value})}/>
      <div className="filters">
        <FilterPicker kind="element" model={model} lang={book.lang} options={model.types} selected={elements}
          change={v=>update({elements:v})} exact={exact} setExact={v=>update({exact:v})}/>
        <FilterPicker kind={habitats?'capacity':'rarity'} model={model} lang={book.lang} options={habitats?model.capacities:[...model.ranks.keys()].sort((a,b)=>['Common','Rare','Super Rare','Ultra Rare'].indexOf(a)-['Common','Rare','Super Rare','Ultra Rare'].indexOf(b))}
          selected={values} change={v=>update({values:v})}/>
        {!habitats && <FilterPicker key={originKey} kind="origin" lang={book.lang} options={model[originKey]}
          selected={origins} change={setOrigins}/>}
        <Button id="favorites-toggle" className={isFav?'active':''} aria-pressed={isFav}
          icon={isFav?<StarFilled/>:<StarOutlined/>} onClick={()=>{book.setScope(isFav?'all':'fav');setLimit(60);}}>收藏 {book.fav.size}</Button>
        <Button id="favourite-group-toggle" className={book.active?'active':''} icon={<FolderOpenOutlined/>}
          onClick={()=>book.setDialog('manage')}>{book.active?.name || '收藏分组'}</Button>
      </div>
    </div>
    <div className="result-bar">
      <div className="result-left">
        <span id="summary" aria-live="polite">{ticket?'票券圣殿':habitats?'栖息地':'图鉴'} <b>{list.length.toLocaleString()}</b> {unit}
          <span className="shown"> · 已显示 {shown.length.toLocaleString()} {unit}</span></span>
        {!ticket && (upcoming>0 || previews) && <Button className="preview-filter" size="small" type={previews?'primary':'text'}
          aria-pressed={previews} onClick={()=>update({previews:!previews})}>只看预告 {upcoming}</Button>}
        {book.active && <Tag closable onClose={()=>book.setScope('all')}>{book.active.name}</Tag>}
        {elements.map(t=><Tag key={t} closable onClose={()=>update({elements:elements.filter(k=>k!==t)})}>{elementName(t,book.lang,model.data)}</Tag>)}
        {values.map(r=><Tag key={r} closable onClose={()=>update({values:values.filter(k=>k!==r)})}>{habitats?'容纳 '+r+' 条龙':book.lang==='zh'?model.ranks.get(r):r}</Tag>)}
        {origins.map(o=><Tag key={'origin-'+o} className="origin-tag" closable
          onClose={()=>setOrigins(origins.filter(k=>k!==o))}>{originName(o,book.lang)}</Tag>)}
        {dirty && <Button size="small" type="link" onClick={clear}>清空筛选</Button>}
      </div>
      {!ticket && <label className="newest"><Switch id="newest-first" size="small" checked={latest} onChange={v=>update({latest:v})}/> 最新发布优先</label>}
    </div>
    {shown.length ? <div id="grid" className="grid">
      {shown.map((d,i)=><Card key={d.gameId} priority={i<firstScreen} {...{d,model,book,open,ticket,latest:latest&&!ticket,navigate}}/>)}
    </div> : <div className="blank"><Empty description={book.scope==='fav' && !book.fav.size?'点击卡片上的星标，即可在这里查看收藏。':'没有符合条件的'+noun}>
      <Button onClick={clear}>查看全部</Button></Empty></div>}
    {list.length>limit && <Button className="load-more" onClick={()=>setLimit(n=>n+60)} icon={<PlusOutlined/>}>
      加载更多 · 还有 {(list.length-limit).toLocaleString()} {unit}</Button>}
  </section>;
}

function BackTop() {
  const [top,setTop]=useState(false);
  useEffect(()=>{
    const scroll=()=>setTop(window.scrollY>500);
    window.addEventListener('scroll',scroll,{passive:true});
    scroll();
    return ()=>window.removeEventListener('scroll',scroll);
  },[]);
  return top && <Button className="back-top" aria-label="返回顶部" title="返回顶部" shape="circle" size="large"
    icon={<ArrowUpOutlined/>} onClick={()=>window.scrollTo({top:0,behavior:theme.token.motion?'smooth':'instant'})}/>;
}

const scripts = new Map();
function loadScript(file) {
  if (!scripts.has(file)) {
    const script=document.createElement('script');
    script.src='./'+file+'?v=20270102-origins';
    scripts.set(file,new Promise((resolve,reject)=>{
      script.onload=resolve;
      script.onerror=()=>{scripts.delete(file);script.remove();reject();};
      document.head.appendChild(script);
    }));
  }
  return scripts.get(file);
}

function Planner(props) {
  const [ready,setReady]=useState(!!(window.DSCPlanner && window.createBreeder));
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if (ready || failed) return;
    let active=true;
    Promise.all([loadScript('breeding.js'),loadScript('planner.js')]).then(()=>{
      if (active) setReady(true);
    },()=>{if (active) setFailed(true);});
    return ()=>{active=false;};
  },[ready,failed]);
  if (failed) return <div className="blank" role="alert">繁育推荐加载失败<Button onClick={()=>setFailed(false)}>重试</Button></div>;
  if (!ready) return <div className="blank" role="status">正在加载繁育推荐…</div>;
  return <window.DSCPlanner {...props}/>;
}

function App() {
  const [notify,holder]=message.useMessage();
  const dragons=useLibrary(notify);
  const homes=useLibrary(notify,true);
  const [model,setModel]=useState(()=>catalogModel(window.DSC_DATA));
  const [route,setRoute]=useState(readRoute);
  const [detail,show]=useState(null);
  const [filters,setFilters]=useState(defaultFilters);
  const [homeFilters,setHomeFilters]=useState(defaultFilters);
  const [limit,setLimit]=useState(60);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState('');
  const loading=useRef(false);
  const showPlan=['breed','pair','saved'].includes(route.name);
  const page=showPlan?'breed':route.name;
  const habitats=page==='habitats';
  const book=habitats?{...homes,lang:dragons.lang,setLang:dragons.setLang}:dragons;
  const update=patch=>{
    const change=habitats?setHomeFilters:setFilters;
    change(prev=>({...prev,...patch}));
    setLimit(60);
  };
  const navigate=(type,a,b,goal)=>{
    const dest=type==='pair'?'pair/'+(a||0)+'/'+(b||0)+(goal?'/'+goal:''):type==='breed' && a?'breed/'+a:type;
    if (location.hash!=='#'+dest) location.hash=dest;
    if (type!==route.name) window.scrollTo({top:0,behavior:'instant'});
  };
  const open=(d,stage=3)=>show({d,stage});
  const refresh=async (quiet=false)=>{
    if (local || (loading.current && (quiet || loading.current==='manual'))) return;
    const mode=quiet?'background':'manual';
    loading.current=mode;
    if (!quiet) setBusy(true);
    try {
      const result=await DragonCatalog.check(model.data,model.all,quiet);
      if (loading.current!==mode) return;
      if (!result) {
        if (!quiet) {notify.success('已是网站最新数据');setNote('已是网站最新数据');}
        return;
      }
      const next=catalogModel(result.data,result.dragons);
      const n=next.all.length-model.all.length;
      const added=next.habitats.all.length-model.habitats.all.length;
      setModel(next);
      setFilters(f=>({...f,elements:f.elements.filter(t=>next.types.includes(t)),
        origins:f.origins.filter(o=>next.origins.has(o)),ticketOrigins:f.ticketOrigins.filter(o=>next.ticketOrigins.has(o))}));
      setHomeFilters(f=>({...f,elements:f.elements.filter(t=>next.habitats.types.includes(t)),
        values:f.values.filter(v=>next.habitats.capacities.includes(v))}));
      show(null);
      const changes=[n && n+' 条龙',added && added+' 个栖息地'].filter(Boolean);
      const news=changes.length?'新增 '+changes.join('、')+'，图鉴已更新':'图鉴资料已更新';
      setNote(news);
      if (!quiet) notify.success(news);
    } catch {
      if (!quiet) {setNote('刷新失败，已保留当前图鉴');notify.warning('刷新失败，已保留当前图鉴');}
    } finally {
      if (loading.current===mode) loading.current=false;
      if (!quiet) setBusy(false);
    }
  };
  useEffect(()=>{
    if (cachedStart && navigator.onLine) refresh(true);
  },[]);
  useEffect(()=>{
    window.DSC_DATA=model.data;
    window.DRAGONS=model.all;
    const next=Math.min(...[...model.all,...model.habitats.all].filter(model.pending).map(d=>d.release));
    const timer=Number.isFinite(next) && setTimeout(()=>{
      setModel(current=>catalogModel(current.data));
    },Math.min(2147483647,Math.max(0,next*1000-Date.now())));
    let leftAt=0;
    const resume=()=>{
      if (document.hidden) leftAt=Date.now();
      else if (leftAt && Date.now()-leftAt>1800000) refresh(true);
    };
    const online=()=>refresh(true);
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('online',online);
    return ()=>{
      clearTimeout(timer);
      document.removeEventListener('visibilitychange',resume);
      window.removeEventListener('online',online);
    };
  },[model]);
  useEffect(()=>{
    const hash=()=>{setRoute(readRoute());show(null);};
    window.addEventListener('hashchange',hash);
    return ()=>window.removeEventListener('hashchange',hash);
  },[]);
  useEffect(()=>setLimit(60),[book.scope,route.name]);
  return <>
    {holder}
    <Header {...{page,book,navigate,model,busy}} refresh={()=>refresh()}/>
    <main className="wrap">
      <div className="section-title">
        <h2>{showPlan?'繁育推荐':page==='ticket'?'票券圣殿':habitats?'栖息地图鉴':'图鉴'}</h2>
        <span className="sr-only" id="refresh-status" role="status">{note}</span>
      </div>
      {showPlan ? <Planner key={model.data.revision+'-'+model.data.asOf} {...{book,model,route,navigate,open}}/>
        : <Catalog key={habitats?'habitats':'dragons'} model={habitats?model.habitats:model}
          filters={habitats?homeFilters:filters} {...{habitats,book,update,limit,setLimit,open,navigate}} ticket={page==='ticket'}/>}
    </main>
    <footer className="wrap site-footer">
      <span>非官方粉丝图鉴 · 仅供查阅 · 禁止商业用途</span>
      <a href="https://github.com/Kaizo815/DSC/issues" target="_blank" rel="noreferrer">问题反馈</a>
    </footer>
    {detail && (habitats ? <HabitatDetail d={detail.d} model={model.habitats} {...{book,open}} close={()=>show(null)}/>
      : <DragonDetail {...{detail,book,model}} close={()=>show(null)} goTarget={id=>navigate('breed',id)}/>)}
    {book.dialog && <GroupsDialog book={book}/>}
    <BackTop/>
  </>;
}

const root=createRoot(document.getElementById('root'));
if (!window.DSC_DATA || typeof DragonCatalog==='undefined') {
  root.render(<div className="boot">图鉴文件未能加载。<button onClick={()=>location.reload()}>重新加载</button></div>);
} else {
  root.render(<ConfigProvider locale={zhCN} theme={theme}><App/></ConfigProvider>);
}
if (!local && 'serviceWorker' in navigator) {
  window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',
    {scope:'./',updateViaCache:'none'}).catch(()=>{}),{once:true});
}
