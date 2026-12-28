import { useState, useMemo, useEffect, useRef } from 'react';
import Input from 'antd/es/input';
import Modal from 'antd/es/modal';
import Button from 'antd/es/button';
import Checkbox from 'antd/es/checkbox';
import Empty from 'antd/es/empty';
import Segmented from 'antd/es/segmented';
import Spin from 'antd/es/spin';
import Select from 'antd/es/select';
import { ArrowRightOutlined, DownOutlined, SearchOutlined, CloseCircleFilled, PlusOutlined, SwapOutlined, ClockCircleOutlined, StarOutlined, StarFilled } from '@ant-design/icons';
import { title, rarity, elementName, Elements, Picture, TraitLine, duration, nameQuery, nameRank } from './dragon-ui.jsx';
import { FavActions, pairKey } from './library.jsx';
import { FilterPicker } from './filter-picker.jsx';

function TypeIcons({d,lang,model}) {
  return <span className="type-icons">{d.definition.types.map((type,i)=>{
    const name=elementName(type,lang,model.data);
    return d.elementImages[i] ? <img key={type} alt={name} src={d.elementImages[i]}/> : <span key={type}>{name}</span>;
  })}</span>;
}

function DragonSelect({value, onChange, model, lang, parent=false, allowed, label, id}) {
  const [elements, setElements] = useState([]);
  const [exact, setExact] = useState(true);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(32);
  const search = useRef(null);
  const focusOnOpen = useRef(false);
  const list = useRef(null);
  const options = useMemo(() => {
    const source = exact ? model.exactAll(elements) : model.all;
    return source.filter(d => (!parent || model.engine.parentIds.has(d.gameId)) &&
      (!allowed || allowed.has(d.gameId)) &&
      (exact || elements.every(t=>d.definition.types.includes(t))));
  },[model,parent,allowed,elements,exact]);
  const matches = useMemo(()=>{
    const q=nameQuery(query);
    if (!q) return options;
    return options.filter(d=>d.search.includes(q)).sort((a,b)=>nameRank(a,q)-nameRank(b,q));
  },[options,query]);
  useEffect(()=>{
    setLimit(32);
    if (list.current) list.current.scrollTop=0;
  },[matches,open]);

  function showPicker(focus) {
    focusOnOpen.current=focus;
    setQuery('');
    setOpen(true);
  }
  function choose(next) {
    setOpen(false);
    onChange(next);
  }
  function move(event) {
    if (event.nativeEvent.isComposing || event.keyCode===229) return;
    if (event.key==='ArrowDown' || event.key==='ArrowUp') {
      event.preventDefault();
      const down=event.key==='ArrowDown';
      if (event.target===search.current?.input) list.current?.firstElementChild?.focus();
      else if (down) event.target.nextElementSibling?.focus();
      else if (event.target.previousElementSibling) event.target.previousElementSibling.focus();
      else search.current?.focus();
    }
  }
  const filterProps={kind:'element', options:model.types, selected:elements, change:setElements,
    model,lang,exact,setExact};
  const selected=model.byId.get(value);
  return <div className="dragon-picker">
    <div className="dragon-select">
      <button id={id} type="button" className={'choose-dragon'+(selected?'':' placeholder')}
        aria-haspopup="dialog" aria-expanded={open} aria-label={label+(selected?' '+title(selected,lang):'')}
        onClick={()=>showPicker(true)}>
        <SearchOutlined/><span>{selected?title(selected,lang):label}</span>
      </button>
      {selected && <button type="button" className="clear-dragon" aria-label={'清空'+label.slice(2)}
        onClick={()=>choose(null)}><CloseCircleFilled/></button>}
    </div>
    <FilterPicker {...filterProps} id={id+'-element'} count={options.length} onApply={()=>showPicker(false)}/>
    <Modal open={open} onCancel={()=>setOpen(false)} title={label} width={480} footer={null}
      mask={{closable:false}} className="dragon-dialog" destroyOnHidden>
      <div className="picker-search">
        <Input ref={search} id={id+'-search'} autoFocus={focusOnOpen.current} prefix={<SearchOutlined/>} placeholder="搜索中英文龙名"
          aria-label="搜索龙名" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false}
          enterKeyHint="done" allowClear value={query} onChange={event=>setQuery(event.target.value)}
          onKeyDown={move} onPressEnter={event=>{
            if (!event.nativeEvent.isComposing && event.keyCode!==229) {
              event.preventDefault();
              search.current?.blur();
            }
          }}/>
        <FilterPicker {...filterProps} id={id+'-search-element'} count={matches.length} onApply={()=>search.current?.blur()}/>
      </div>
      <div className="picker-results" ref={list} onKeyDown={move} onScroll={event=>{
        const el=event.currentTarget;
        if (el.scrollHeight-el.scrollTop-el.clientHeight<150 && limit<matches.length) setLimit(limit+32);
      }}>
        {matches.slice(0,limit).map(d=><button type="button" key={d.gameId}
          className="dragon-option" aria-pressed={d.gameId===value} onClick={()=>choose(d.gameId)}>
          <Picture lang={lang} d={d}/><span><b>{title(d,lang)}</b>
            {!parent && model.status(d.definition)==='off' && <small>不可繁育</small>}</span>
          <TypeIcons d={d} lang={lang} model={model}/>
        </button>)}
        {!matches.length && <div className="picker-empty" role="status">没有符合条件的龙</div>}
        {limit<matches.length && <Button type="link" block onClick={()=>setLimit(limit+32)}>加载更多</Button>}
      </div>
    </Modal>
  </div>;
}

const PAGE_SIZE=10;
const DIAMOND=1006;

function usePlans(model, id, allowed, level) {
  const [result, setResult] = useState(null);
  const [next, setNext] = useState(null);
  const idle = useRef(null);
  useEffect(() => () => {
    idle.current?.terminate();
    idle.current = null;
  }, [model]);
  const request = useMemo(() => ({model,id,allowed,level}), [model,id,allowed,level]);
  const page=next?.request===request ? next : null;
  useEffect(() => {
    if (!id) return;
    let active = true, worker, timer;
    const previous=page?.previous || [];
    const finish = rows => {
      if (!active) return;
      const plans=rows ? previous.concat(rows.slice(0,PAGE_SIZE)) : (page ? previous : null);
      setResult({request,page,plans,more:rows ? rows.length>PAGE_SIZE : !!page,failed:!rows});
    };
    const options = {allowed,level,limit:PAGE_SIZE+1,after:previous.at(-1)?.score};
    const fallback = () => {
      worker?.terminate();
      timer = setTimeout(() => {
        if (!active) return;
        try { finish(model.engine.recommend(id, options)); } catch { finish(null); }
      }, 0);
    };
    try {
      if (location.protocol==='file:' || typeof Worker === 'undefined') fallback();
      else {
        const reuse = !!idle.current;
        worker = idle.current || new Worker('./breeding-worker.js?v=20261228-dracopedia');
        idle.current = null;
        worker.onmessage = event => {
          if (!active) return;
          if (event.data.failed) fallback();
          else {
            worker.onmessage = worker.onerror = null;
            idle.current = worker;
            worker = null;
            finish(event.data.plans);
          }
        };
        worker.onerror = event => { event.preventDefault(); fallback(); };
        worker.postMessage({snapshot:reuse ? undefined : model.data, target:id, options});
      }
    } catch { fallback(); }
    return () => {active=false;clearTimeout(timer);worker?.terminate();};
  }, [request,page]);
  const current=result?.request===request ? result : null;
  return {
    plans:current?.plans,more:current?.more,loading:current?.page!==page,failed:current?.failed,
    loadMore:()=>setNext({request,previous:current.plans}),
  };
}

function Parent({id,model,lang,open}) {
  const d = model.byId.get(id);
  return <button type="button" className="parent" onClick={()=>open(d)} title={'查看 '+title(d,lang)}>
    <Picture lang={lang} key={id} d={d}/><span><b>{title(d,lang)}</b><Elements d={d} lang={lang} model={model} compact/></span>
  </button>;
}

function OutcomePreview({ids,model,lang}) {
  const groups=new Map();
  for (const id of ids) {
    const d=model.byId.get(id);
    const key=d.definition.types.slice().sort().join('/');
    const group=groups.get(key);
    if (group) group.count++;
    else groups.set(key,{key,d,count:1});
  }
  return <span className="outcome-preview">
    {Array.from(groups.values(),({key,d,count})=><span className="outcome-group" key={key}>
      <TypeIcons d={d} lang={lang} model={model}/>
      {count>1 && <span>×{count}</span>}
    </span>)}
  </span>;
}

const rarityCodes=['','C','R','SR','UR'];
const sortOptions=[
  {label:'按时长 ↑',value:'time',title:'孵化时间从短到长'},
  {label:'按稀有度 ↓',value:'rarity',title:'稀有度从高到低'},
];

function Results({ids,target,model,book,open}) {
  const {lang,offspringSort,setOffspringSort}=book;
  const rows=useMemo(()=>{
    // The engine already orders by hatch time. Stable sorting keeps that order within each tier.
    const list=ids.map(id=>model.byId.get(id));
    if (offspringSort==='rarity') list.sort((a,b)=>
      Number(b.gameId===target)-Number(a.gameId===target) || b.definition.rarity-a.definition.rarity);
    return list;
  },[ids,target,model,offspringSort]);
  if (!ids.length) return <p className="results muted result-hint">暂无常规后代</p>;
  return <div className="results">
    <div className="offspring-sort between">
      <span>后代排序</span>
      <Segmented aria-label="后代排序" options={sortOptions} value={offspringSort} onChange={setOffspringSort}/>
    </div>
    <table className="outcomes">
    <thead><tr><th>后代名称</th><th>属性</th>
      <th aria-sort={offspringSort==='rarity'?'descending':undefined}>稀有度</th>
      <th aria-sort={offspringSort==='time'?'ascending':undefined}>孵化时间</th></tr></thead>
    <tbody>{rows.map(d=>{
      const id=d.gameId;
      return <tr key={id} data-dragon={id} className={id===target?'goal':''}>
        <td><button className="child" type="button" onClick={()=>open(d)}>
          <Picture lang={lang} d={d}/><span><b>{title(d,lang)}</b>{id===target && <em>目标</em>}
          {d.definition.level>0 && <small>双亲均需 {d.definition.level} 级</small>}</span>
        </button></td>
        <td><TypeIcons d={d} lang={lang} model={model}/></td>
        <td><abbr className={'rarity rank-'+d.definition.rarity} title={rarity(d,lang)}
          aria-label={rarity(d,lang)}>{rarityCodes[d.definition.rarity]}</abbr></td>
        <td>{duration(d.seconds)}</td>
      </tr>;
    })}</tbody>
  </table></div>;
}

function PairStar({a,b,target,level,book,model,showLabel=false}) {
  const saved=book.pairs.has(pairKey(a,b));
  const label=saved?'取消收藏组合':'收藏组合';
  const names=[a,b].map(id=>model.byId.get(id)).filter(Boolean).map(d=>title(d,book.lang)).join(' × ');
  return <button type="button" className="pair-star" aria-pressed={saved}
    aria-label={label+' '+names} title={label} onClick={()=>book.togglePair(a,b,target,level)}>
    {saved?<StarFilled/>:<StarOutlined/>}{showLabel && (saved?'已收藏':'收藏组合')}
  </button>;
}

function SavedGoal({target,model,lang,level,open}) {
  const goal=model.byId.get(target);
  const levels=level===15?'双亲均达 15 级':'至少一方低于 15 级';
  if (!goal) return <div className="saved-info between"><span>自选双亲</span><span>{levels}</span></div>;
  return <button type="button" className="saved-goal" onClick={()=>open(goal)}
    aria-label={'查看目标龙 '+title(goal,lang)}>
    <Picture d={goal} lang={lang} className="goal-art"/>
    <span className="between"><span className="goal-label">目标龙</span>{levels}</span>
    <strong>{title(goal,lang)}</strong>
    <span className="goal-traits">
      <TypeIcons d={goal} lang={lang} model={model}/>
      <span className="incubation"><ClockCircleOutlined/>{duration(goal.seconds)}</span>
    </span>
  </button>;
}

function Plan({plan,index,target,model,book,level,open,goPair,saved=false}) {
  const [expanded,setExpanded] = useState(false);
  const {aId:a,bId:b}=plan;
  const lang=book.lang;
  const ids=plan.outcomes;
  return <article className={'plan' + (expanded?' expanded':'')} data-left={a} data-right={b}>
    {saved && <SavedGoal {...{target,model,lang,level,open}}/>}
    <div className="plan-head">
      <span className="plan-index">{saved?'双亲':index+1}</span>
      <div className="pair">
        <Parent id={a} model={model} lang={lang} open={open}/>
        <PlusOutlined className="join"/>
        <Parent id={b} model={model} lang={lang} open={open}/>
      </div>
      <button className="result-button" type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        <OutcomePreview ids={ids} model={model} lang={lang}/>
        <b>{ids.length} 种后代</b><DownOutlined rotate={expanded?180:0}/>
      </button>
      <PairStar {...{a,b,target,level,book,model}}/>
    </div>
    {expanded && <>
      {a===b && <p className="muted result-hint">需两只同名龙</p>}
      <Results ids={ids} target={plan.target} model={model} book={book} open={open}/>
      <div className="plan-end"><Button type="link" size="small" onClick={()=>goPair(a,b,plan.target)}>查看此组合 <ArrowRightOutlined/></Button></div>
    </>}
  </article>;
}

function Recommended({target,book,model,level,allowed,open,goPair}) {
  const d=model.byId.get(target);
  const state=model.engine.status(d?.definition);
  const valid=!!d && state!=='off' && (d.definition.level||0)<=level;
  const ranked=usePlans(model,valid?target:null,allowed,level);
  const diamondPlan=useMemo(()=>{
    if (!valid || target===DIAMOND || (allowed && !allowed.has(DIAMOND))) return null;
    return model.engine.recommend(target,{level,allowed:new Set([DIAMOND]),limit:1})[0];
  },[model,target,valid,allowed,level]);
  const [selectedDiamond,setSelectedDiamond]=useState(null);
  const onlyDiamond=!!diamondPlan && selectedDiamond===diamondPlan;
  const plans=onlyDiamond ? [diamondPlan] : ranked.plans;
  const recommendations=useRef(null);
  const first=plans?.[0];
  useEffect(()=>{
    if (!first || innerWidth>900) return;
    const frame=requestAnimationFrame(()=>{
      const cards=recommendations.current?.querySelectorAll('.plan');
      if (cards?.length) cards[Math.min(4,cards.length-1)].scrollIntoView({block:'nearest'});
    });
    return ()=>cancelAnimationFrame(frame);
  },[first]);
  const lang=book.lang;
  if (!d) return <div className="blank"><Empty description="请选择目标龙"/></div>;
  return <div className="plan-layout">
    <aside className="target-info">
      <div className="between">
        <h2>{title(d,lang)}</h2>
        <FavActions book={book} dragon={d}/>
      </div>
      <div className="portrait hero-art"><Picture key={d.gameId} d={d} lang={lang} priority/></div>
      <div className="target-facts">
        <Elements d={d} lang={lang} model={model}/>
        <div className="between"><TraitLine d={d} lang={lang}/><span><ClockCircleOutlined/> 孵化 {duration(d.seconds)}</span></div>
      </div>
      {d.definition.level>0 && <p className="attention">双亲均需达到 {d.definition.level} 级。</p>}
      {d.definition.board===2 && <p className="attention">仅限极地区域</p>}
      {!d.definition.noParent && <Button onClick={()=>goPair(target)} block>用作亲本</Button>}
    </aside>
    <div className="recommendations" ref={recommendations}>
      <div className="plan-intro between"><h2>推荐组合</h2>
        {diamondPlan && <Checkbox checked={onlyDiamond}
          onChange={e=>setSelectedDiamond(e.target.checked ? diamondPlan : null)}>只看双原钻</Checkbox>}
      </div>
      {state==='off' ? <div className="blank">
        <Empty description={d.definition.noParent?'这条龙无法通过繁育获得，也不能作为亲本。':'这条龙无法通过繁育获得，但可以用作亲本。'}/>
      </div> : !valid ? <div className="blank"><Empty description="请勾选双亲均达 15 级，查看满足等级条件的组合。"/></div>
      : plans===undefined ? <div className="blank" role="status"><Spin/> 正在查找组合…</div>
      : !plans ? <div className="blank" role="alert">未能获取组合，请重新选择。</div>
      : !plans.length ? <div className="blank"><Empty description={allowed ? '这个范围内没有匹配的亲本，试试全部亲本。' : '未找到符合当前条件的组合。'}/></div>
      : plans.map((plan,i)=><Plan key={[target,plan.aId,plan.bId,level].join('-')} plan={plan} index={i} target={target}
          model={model} book={book} level={level} open={open} goPair={goPair}/>)}
      {!onlyDiamond && ranked.more && <Button className="load-more more-plans" icon={<PlusOutlined/>}
        loading={ranked.loading} onClick={ranked.loadMore}>{ranked.failed?'重试加载':'查看更多组合'}</Button>}
    </div>
  </div>;
}

function SavedPairs({book,model,open,choose,query}) {
  const [limit,setLimit]=useState(PAGE_SIZE);
  const q=nameQuery(query);
  useEffect(()=>setLimit(PAGE_SIZE),[q]);
  const pairs=useMemo(()=>[...book.pairs.values()].reverse().filter(({a,b,target})=>
    !q || [a,b,target].some(id=>model.byId.get(id)?.search.includes(q))),[book.pairs,model,q]);
  const shown=useMemo(()=>pairs.slice(0,limit).map(item=>{
    const {a,b,level}=item;
    const plan=model.engine.parentIds.has(a) && model.engine.parentIds.has(b)
      ? model.engine.pairResult(a,b,level,item.target) : null;
    return {...item,plan};
  }),[pairs,limit,model]);
  if (!pairs.length) return <div className="blank"><Empty
    description={book.pairs.size?'没有符合条件的组合':'点击组合旁的星标即可收藏'}/></div>;
  return <div className="saved-plans">
    {shown.map(({a,b,level,target,plan},index)=>plan
      ? <Plan key={pairKey(a,b)} saved {...{plan,index,target,model,book,level,open}}
          goPair={()=>choose(a,b,level,plan.target)}/>
      : <article className="plan" key={pairKey(a,b)}>
          <SavedGoal {...{target,model,level,open}} lang={book.lang}/>
          <div className="saved-unavailable between">
            <span>{[a,b].map(id=>model.byId.get(id)).filter(Boolean).map(d=>title(d,book.lang)).join(' × ')} · 组合暂不可用</span>
            <PairStar {...{a,b,target,level,book,model}}/>
          </div>
        </article>)}
    {pairs.length>limit && <Button className="load-more" onClick={()=>setLimit(n=>n+PAGE_SIZE)}
      icon={<PlusOutlined/>}>查看更多组合</Button>}
  </div>;
}

function Manual({a,b,target,model,book,level,allowed,open,choose}) {
  const lang=book.lang;
  const valid=x=>x && (!allowed || allowed.has(x)) && model.engine.parentIds.has(x);
  const first=valid(a)?a:null, second=valid(b)?b:null;
  const result=useMemo(()=>first && second ? model.engine.pairResult(first,second,level,target) : null,[model,first,second,level,target]);
  const picker=(id,change,label,num)=><div className="manual-pick">
    <label htmlFor={'parent-'+num}>{label}</label>
    <DragonSelect value={id} onChange={change} model={model} lang={lang} parent allowed={allowed}
      label={'选择'+label} id={'parent-'+num}/>
    {id && <Parent model={model} lang={lang} open={open} id={id}/>}
  </div>;
  return <div className="manual">
    <div className="manual-parents">
      {picker(first,id=>choose(id,second),'第一亲本',1)}
      <Button shape="circle" aria-label="交换双亲" icon={<SwapOutlined/>} onClick={()=>choose(second,first,target)}/>
      {picker(second,id=>choose(first,id),'第二亲本',2)}
    </div>
    {first && first===second && <p className="attention">需两只同名龙</p>}
    {result ? <div className="manual-results">
      <div className="between manual-heading">
        <h2>可能的后代 <span>{result.outcomes.length} 种</span></h2>
        <PairStar a={first} b={second} target={result.target} showLabel {...{level,book,model}}/>
      </div>
      <Results ids={result.outcomes} target={result.target} model={model} book={book} open={open}/>
    </div> : <div className="blank"><Empty description="请选择双亲"/></div>}
  </div>;
}

export default function Planner({book,model:catalog,route,navigate,open}) {
  const model=useMemo(()=>({...catalog,engine:window.createBreeder(catalog.data)}),[catalog]);
  const pair=route.name==='pair', saved=route.name==='saved', lang=book.lang;
  const [query,setQuery]=useState('');
  const [scope,setScope]=useState('all'), [full,setFull]=useState(true);
  const [lastTarget,setLastTarget]=useState(route.target || null);
  const [lastPair,setLastPair]=useState([route.a,route.b,pair?route.target:null]);
  const level=full?15:14;
  const group=book.groups.find(g=>g.id===scope);
  const allowed=useMemo(()=>scope==='fav'?new Set([...book.fav].map(Number))
    :group?new Set(group.members.map(Number)):null,[group,scope,book.fav]);
  useEffect(()=>{
    if (pair) setLastPair([route.a,route.b,route.target]);
    else if (!saved) setLastTarget(route.target || null);
    if (!saved) setQuery('');
  },[route,pair,saved]);
  useEffect(()=>{
    if (!group && scope!=='all' && scope!=='fav') setScope('all');
  },[scope,group]);
  const selectTarget=id=>navigate('breed',id);
  const goPair=(a,b,goal)=>navigate('pair',a,b,goal);
  const restore=(a,b,savedLevel,goal)=>{
    if (allowed && (!allowed.has(a) || !allowed.has(b))) setScope('all');
    setFull(savedLevel===15);
    goPair(a,b,goal);
  };
  const scopeOptions=[{label:'全部亲本',value:'all'},{label:'仅用我的收藏',value:'fav'},
    ...book.groups.map(g=>({label:g.name,value:g.id}))];
  const target=model.byId.has(route.target) ? route.target : null;
  return <section className="planner">
    <div className="planner-controls">
      <div className="planner-line">
        <Segmented size="large" value={route.name} aria-label="繁育模式"
          options={[{label:'目标推荐',value:'breed'},{label:'自选双亲',value:'pair'},{label:'组合收藏',value:'saved'}]}
          onChange={v=>v==='saved'?navigate('saved'):v==='pair'?goPair(...lastPair):selectTarget(lastTarget)}/>
        {saved ? <Input id="saved-search" size="large" value={query} allowClear prefix={<SearchOutlined/>}
          placeholder="搜索目标龙或亲本" aria-label="搜索目标龙或亲本" onChange={e=>setQuery(e.target.value)}/>
        : !pair && <DragonSelect label="选择目标龙" id="target-dragon"
          value={target} onChange={selectTarget} lang={lang} model={model}/>}
        {!saved && <Select className="parent-range" aria-label="可用亲本范围" value={scope} onChange={setScope} options={scopeOptions}/>}
      </div>
      {!saved && <div className="planner-meta">
        <Checkbox checked={full} onChange={e=>setFull(e.target.checked)}>双亲均达 15 级</Checkbox>
      </div>}
    </div>
    {saved ? <SavedPairs {...{book,model,open,query}} choose={restore}/>
      : pair ? <Manual a={route.a} b={route.b} target={route.target} level={level} model={model} allowed={allowed} book={book} open={open} choose={goPair}/>
      : <Recommended target={target} book={book} model={model} level={level} allowed={allowed} open={open} goPair={goPair}/>}
  </section>;
}
