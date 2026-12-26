import { useState, useMemo, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { ConfigProvider, Button, Checkbox, Empty, Input, message, Popover, Segmented, Switch, Tag } from 'antd';
import zhCN from 'antd/es/locale/zh_CN';
import { AppstoreOutlined, BookOutlined, ClusterOutlined, DownOutlined, ReloadOutlined, StarOutlined, StarFilled,
  FolderOpenOutlined, SearchOutlined, FilterOutlined, ClockCircleOutlined, ArrowUpOutlined, ArrowRightOutlined,
  ExportOutlined, PlusOutlined, CheckOutlined, HistoryOutlined } from '@ant-design/icons';
import { useLibrary, FavActions, GroupsDialog } from './library.jsx';
import { Elements, Picture, catalogModel, title, other, TraitLine, DragonDetail, day, duration, stages, stageName, elementName } from './dragon-ui.jsx';
import Planner from './planner.jsx';

const local = location.protocol==='file:';
const theme = {
  token: { colorPrimary:'#5943c3', colorText:'#1d243a', colorTextSecondary:'#536079', colorTextPlaceholder:'#69758c',
    colorBorder:'#d9deea', colorBgLayout:'#f5f6fb',colorPrimaryBg:'#f0edff', borderRadius:8,
    fontFamily:'Inter,system-ui,-apple-system,"Segoe UI","Microsoft YaHei",sans-serif', controlHeight:36,
    controlHeightLG:42, controlHeightSM:30, fontSize:14, motion:!matchMedia('(prefers-reduced-motion: reduce)').matches },
  components:{ Button:{primaryShadow:'none',defaultShadow:'none'}, Modal:{borderRadiusLG:16},
    Segmented:{trackBg:'#eef0f7',itemSelectedColor:'#4d37ae'}, Popover:{borderRadiusLG:12} },
};
const defaultFilters={search:'',elements:[],exact:true,rarities:[],latest:false};
function readRoute() {
  const [name,first,second] = location.hash.slice(1).split('/');
  if (name==='breed') return {name,target:first===undefined?1057:Number(first)||null};
  if (name==='pair') return {name,a:Number(first)||null,b:Number(second)||null};
  return {name:name==='ticket'?'ticket':'catalog'};
}

function Header({page,book,navigate,model,refresh,busy}) {
  const tabs=[['catalog',<AppstoreOutlined/>,'全部图鉴'],['ticket',<BookOutlined/>,'票券圣殿'],['breed',<ClusterOutlined/>,'繁育推荐']];
  return <header className="site-bar">
    <div className="wrap header-inner">
      <a href="#catalog" className="brand" aria-label="龙族物语图鉴首页">
        <svg width="37" height="37" viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <rect x="1" y="1" width="38" height="38" rx="11" fill="#5943c3"/>
          <path d="M7 16 14 9h12l7 7-13 15L7 16Z" fill="#fff"/>
          <path d="m7 16 8 1 5 14-13-15Zm26 0-8 1-5 14 13-15Z" fill="#bcb1fa"/>
          <path d="m15 17 5-8 5 8H15Z" fill="#d4cdff"/>
          <path d="M7 16h26M15 16l5 15 5-15-5-7-5 7Z" stroke="#5943c3" strokeWidth="1.3" strokeLinejoin="round"/>
        </svg><h1>龙族物语图鉴</h1>
      </a>
      <nav className="nav" aria-label="图鉴栏目">
        {tabs.map(([key,icon,label])=><button type="button" key={key} className={'nav-tab'+(page===key?' selected':'')}
          id={key==='catalog'?'all-catalog-toggle':key==='ticket'?'ticket-catalog-toggle':'breeding-toggle'}
          onClick={()=>page===key?window.scrollTo(0,0):navigate(key,key==='breed'?1057:null)} aria-current={page===key?'page':undefined} aria-pressed={page===key}>
          {icon}{label}{key==='ticket' && <small>{model.tickets.length}</small>}
        </button>)}
      </nav>
      <div className="right-nav">
        <Segmented value={book.lang} aria-label="名称语言" options={[{value:'zh',label:<span id="lang-zh">中文</span>},{value:'en',label:<span id="lang-en">EN</span>}]}
          onChange={book.setLang} size="small"/>
        {!local && <Button id="refresh-catalog" aria-label="刷新图鉴" icon={<ReloadOutlined/>} onClick={refresh} loading={busy} title="检查网站已发布的数据"><span>刷新图鉴</span></Button>}
      </div>
    </div>
  </header>;
}

function FilterPicker({kind,selected,change,options,exact,setExact,model,lang}) {
  const isElement=kind==='element';
  const empty=isElement?'所有属性':'所有稀有度';
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    if (!open) return;
    const escape=e=>{
      if (e.key==='Escape') {
        setOpen(false);
        document.getElementById(kind+'-toggle')?.focus();
      }
    };
    document.addEventListener('keydown',escape);
    return ()=>document.removeEventListener('keydown',escape);
  },[open,kind]);
  const label=key=>isElement?elementName(key,lang,model.data):lang==='zh'?model.ranks.get(key):key;
  const toggle=key=>change(selected.includes(key)?selected.filter(v=>v!==key):[...selected,key]);
  const active=selected.length>0;
  const shown=active?(selected.length===1?label(selected[0]):selected.length+' 种'+(isElement?'属性':'稀有度')):empty;
  return <Popover trigger="click" placement="bottomRight" open={open} onOpenChange={setOpen} arrow={false}
    autoAdjustOverflow={true} destroyOnHidden content={<div className={'picker '+kind+'-picker'} id={kind+'-options'}>
      <div className="picker-top">
        {isElement ? <Checkbox id="element-exact" checked={exact} onChange={e=>setExact(e.target.checked)}>完全匹配</Checkbox> : <strong>稀有度</strong>}
        <Button type="link" size="small" onClick={()=>change([])} disabled={!active}>清空</Button>
      </div>
      {isElement && <div className="match-hint">{exact?'仅显示属性组合完全相同的龙，顺序不限。':'必须包含全部已选属性，也可有其他属性。'}</div>}
      <div className="choices" role="group" aria-label={empty}>
        {options.map(key=>{
          const selectedKey=selected.includes(key);
          const src=isElement && model.data.icons[model.data.labels[key]];
          return <button key={key} type="button" data-value={isElement?model.data.labels[key]:key}
            className={kind+'-choice'+(selectedKey?' chosen':'')} aria-pressed={selectedKey} onClick={()=>toggle(key)}>
            {src && <img alt="" src={src}/>}<span>{label(key)}</span>{selectedKey && <CheckOutlined/>}
          </button>;
        })}
      </div>
      <div className="picker-bottom"><span>{active?'已选 '+selected.length+' 种':'可多选'}</span>
        <Button size="small" type="primary" onClick={()=>setOpen(false)}>完成</Button></div>
    </div>}>
    <Button id={kind+'-toggle'} className={'filter-button'+(active?' active':'')} aria-expanded={open}>
      {isElement && active && model.data.icons[model.data.labels[selected[0]]] ?
        <img alt="" src={model.data.icons[model.data.labels[selected[0]]]}/> : isElement && <FilterOutlined/>}
      <span>{active&&isElement&&exact?'仅 ':''}{shown}</span><DownOutlined/>
    </Button>
  </Popover>;
}

function CatalogCard({d,model,book,open,ticket,latest,navigate}) {
  const lang=book.lang, name=title(d,lang), status=model.engine.status(d.definition);
  const off=status==='off', parent=!d.definition.noParent;
  return <article className="card" data-id={d.gameId}>
    <div className="card-head">
      <div><h2><button type="button" onClick={()=>open(d)}>{ticket?d.ticket+'. ':''}{name}</button></h2>
        <div className="secondary-name">{other(d,lang)!==name?other(d,lang):'#'+d.gameId}</div>
      </div>
      <FavActions book={book} dragon={d}/>
    </div>
    <div className="card-traits">
      <Elements d={d} model={model} lang={lang}/><TraitLine d={d} lang={lang}/>
    </div>
    <div className="forms">{stages.map((s,i)=><button className="form" type="button" key={s} onClick={()=>open(d,i)}
        aria-label={'放大查看 '+name+' '+stageName(i,lang)}>
        <span><Picture d={d} stage={i}/></span><small>{stageName(i,lang)}</small>
      </button>)}</div>
    <div className="card-foot">
      <span className="incubation" title="孵化时间"><ClockCircleOutlined/>{duration(d.seconds)}</span>
      {d.source && <a className="origin" href={d.source} target="_blank" rel="noreferrer" aria-label={'在 Fandom 查看 '+name}>Fandom <ExportOutlined/></a>}
      {off && !parent ? <span className="off-tag">不可繁育</span> : <button type="button" className="quick-breed"
        onClick={()=>navigate(off?'pair':'breed',d.gameId)}>{off?'用作亲本':status==='uncertain'?'查看配方':'繁育推荐'} <ArrowRightOutlined/></button>}
    </div>
    {latest && d.release>0 && <span className="release-date">{day(d.release)} 发布</span>}
  </article>;
}

function Catalog({model,book,filters,update,limit,setLimit,ticket,open,navigate}) {
  const {search,elements,rarities,exact,latest}=filters;
  const isFav=book.scope==='fav';
  const dirty=!!(search || elements.length || rarities.length || book.scope!=='all');
  const list=useMemo(()=>{
    const keyword=search.trim().toLowerCase();
    const rows=exact ? (ticket?model.exactTickets:model.exactAll)(elements)
      : ticket ? model.tickets : model.all;
    const matches=rows.filter(d=>
      (!book.allowed || book.allowed.has(String(d.gameId))) &&
      (!rarities.length || rarities.includes(d.rarity)) &&
      (exact || elements.every(t=>d.definition.types.includes(t))) &&
      (!keyword || d.search.includes(keyword)));
    if (!ticket && latest) matches.sort((a,b)=>b.release-a.release || b.gameId-a.gameId);
    return matches;
  },[ticket,model,search,elements,rarities,exact,latest,book.allowed]);
  const clear=()=>{update({...defaultFilters,latest,exact});book.setScope('all');};
  const shown=list.slice(0,limit);
  return <section className="catalog">
    <div className="tools">
      <Input id="search" value={search} allowClear prefix={<SearchOutlined/>}
        aria-label="搜索图鉴" placeholder="搜索中英文龙名、编号、属性或稀有度" onChange={e=>update({search:e.target.value})}/>
      <div className="filters">
        <FilterPicker kind="element" model={model} lang={book.lang} options={model.types} selected={elements}
          change={v=>update({elements:v})} exact={exact} setExact={v=>update({exact:v})}/>
        <FilterPicker kind="rarity" model={model} lang={book.lang} options={[...model.ranks.keys()].sort((a,b)=>['Common','Rare','Super Rare','Ultra Rare'].indexOf(a)-['Common','Rare','Super Rare','Ultra Rare'].indexOf(b))}
          selected={rarities} change={v=>update({rarities:v})}/>
        <Button id="favorites-toggle" className={isFav?'active':''} aria-pressed={isFav}
          icon={isFav?<StarFilled/>:<StarOutlined/>} onClick={()=>{book.setScope(isFav?'all':'fav');setLimit(60);}}>收藏 {book.fav.size}</Button>
        <Button id="favourite-group-toggle" className={book.active?'active':''} icon={<FolderOpenOutlined/>}
          onClick={()=>book.setDialog('manage')}>{book.active?.name || '收藏分组'}</Button>
      </div>
    </div>
    <div className="result-bar">
      <div className="result-left">
        <span id="summary" aria-live="polite">{ticket?'票券圣殿':'全部图鉴'} <b>{list.length.toLocaleString()}</b> 条
          <span className="shown"> · 已显示 {shown.length.toLocaleString()} 条</span></span>
        {book.active && <Tag closable onClose={()=>book.setScope('all')}>{book.active.name}</Tag>}
        {elements.map(t=><Tag key={t} closable onClose={()=>update({elements:elements.filter(k=>k!==t)})}>{elementName(t,book.lang,model.data)}</Tag>)}
        {rarities.map(r=><Tag key={r} closable onClose={()=>update({rarities:rarities.filter(k=>k!==r)})}>{book.lang==='zh'?model.ranks.get(r):r}</Tag>)}
        {dirty && <Button size="small" type="link" onClick={clear}>清空筛选</Button>}
      </div>
      {!ticket && <label className="newest"><Switch id="newest-first" size="small" checked={latest} onChange={v=>update({latest:v})}/> 最新发布优先</label>}
    </div>
    {book.lang==='zh' && <p id="machine-translation-note">部分龙名使用参考译名，可对照英文名或编号查找。</p>}
    {shown.length ? <div id="grid" className="grid">
      {shown.map(d=><CatalogCard key={d.gameId} {...{d,model,book,open,ticket,latest:latest&&!ticket,navigate}}/>)}
    </div> : <div className="blank"><Empty description={book.scope==='fav' && !book.fav.size?'点击龙卡上的星标，即可在这里查看收藏。':'没有符合条件的龙'}>
      <Button onClick={clear}>查看全部</Button></Empty></div>}
    {list.length>limit && <Button className="load-more" onClick={()=>setLimit(n=>n+60)} icon={<PlusOutlined/>}>
      加载更多 · 还有 {(list.length-limit).toLocaleString()} 条</Button>}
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

function App() {
  const [notify,holder]=message.useMessage();
  const book=useLibrary(notify);
  const [model,setModel]=useState(()=>catalogModel(window.DSC_DATA));
  const [route,setRoute]=useState(readRoute);
  const [detail,show]=useState(null);
  const [filters,setFilters]=useState(defaultFilters);
  const [limit,setLimit]=useState(60);
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState('');
  const loading=useRef(false);
  const showPlan=['breed','pair'].includes(route.name);
  const page=showPlan?'breed':route.name;
  const update=patch=>{setFilters(prev=>({...prev,...patch}));setLimit(60);};
  const navigate=(type,a,b)=>{
    const dest=type==='pair'?'pair/'+(a||0)+'/'+(b||0):type==='breed'?'breed/'+(a||0):type;
    if (location.hash!=='#'+dest) location.hash=dest;
    if (type!==route.name) window.scrollTo({top:0,behavior:'instant'});
  };
  const open=(d,stage=3)=>show({d,stage});
  const refresh=async (quiet=false)=>{
    if (loading.current || local) return;
    loading.current=true;
    setBusy(true);
    try {
      const result=await DragonCatalog.check(model.data,model.all);
      if (!result) {
        if (!quiet) {notify.success('已是网站最新数据');setNote('已是网站最新数据');}
        return;
      }
      const next=catalogModel(result.data,result.dragons);
      const n=next.all.length-model.all.length;
      setModel(next);
      setFilters(f=>({...f,elements:f.elements.filter(t=>next.types.includes(t))}));
      show(null);
      const news=n?'新增 '+n+' 条龙，图鉴已更新':'图鉴资料已更新';
      setNote(news);
      notify.success(news);
    } catch {setNote('检查更新失败，已保留当前图鉴');notify.warning('检查更新失败，已保留当前图鉴');}
    finally {loading.current=false;setBusy(false);}
  };
  useEffect(()=>{
    window.DSC_DATA=model.data;
    window.DRAGONS=model.all;
    let leftAt=0;
    const resume=()=>{
      if (document.hidden) leftAt=Date.now();
      else if (leftAt && Date.now()-leftAt>1800000) refresh(true);
    };
    const online=()=>refresh(true);
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('online',online);
    return ()=>{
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
        <h2>{showPlan?'繁育推荐':page==='ticket'?'票券圣殿':'全部图鉴'}</h2>
        <span id="catalog-date"><HistoryOutlined/> 数据更新于 {day(model.data.updated)}</span>
        <span className="sr-only" id="refresh-status" role="status">{note}</span>
      </div>
      {showPlan ? <Planner key={model.data.revision} {...{book,model,route,navigate,open}}/>
        : <Catalog {...{model,book,filters,update,limit,setLimit,open,navigate}} ticket={page==='ticket'}/>}
    </main>
    <footer className="wrap site-footer">
      <span>龙族物语交流 Q 群 140614920</span>
      <span>非官方粉丝图鉴 · 仅供查阅 · 禁止商业用途</span>
      <a href="mailto:3121534446@qq.com">侵权联系 3121534446@qq.com</a>
    </footer>
    {detail && <DragonDetail {...{detail,book,model}} close={()=>show(null)} goTarget={id=>navigate('breed',id)} goPair={id=>navigate('pair',id)}/>}
    {book.dialog && <GroupsDialog book={book}/>}
    <BackTop/>
  </>;
}

const root=createRoot(document.getElementById('root'));
if (!window.DSC_DATA || !window.createBreeder || typeof DragonCatalog==='undefined') {
  root.render(<div className="boot">图鉴文件未能加载。<button onClick={()=>location.reload()}>重新加载</button></div>);
} else {
  root.render(<ConfigProvider locale={zhCN} theme={theme}><App/></ConfigProvider>);
}
if (!local && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js?v=20261227-plan1',{scope:'./',updateViaCache:'none'}).catch(()=>{});
}
