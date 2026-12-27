import { useState, useMemo, useEffect, useRef } from 'react';
import Button from 'antd/es/button';
import Checkbox from 'antd/es/checkbox';
import Empty from 'antd/es/empty';
import Segmented from 'antd/es/segmented';
import Spin from 'antd/es/spin';
import Select from 'antd/es/select';
import { ArrowRightOutlined, DownOutlined, SearchOutlined, PlusOutlined, SwapOutlined, ClockCircleOutlined } from '@ant-design/icons';
import { title, elementName, Elements, Picture, Portrait, TraitLine, duration, nameQuery, nameRank } from './dragon-ui.jsx';
import { FavActions } from './library.jsx';
import { FilterPicker } from './filter-picker.jsx';

function DragonSelect({value, onChange, model, lang, parent=false, allowed, label, id, onlyNormal=false}) {
  const [elements, setElements] = useState([]);
  const [exact, setExact] = useState(true);
  const [open, setOpen] = useState(false);
  const select = useRef(null);
  const navigating = useRef(false);
  // Finishing input on a phone can send Enter, a blur without a focus target, or both.
  function onKey(event) {
    if (event.target.id!==id) return;
    if (event.nativeEvent.isComposing || event.keyCode===229) {
      event.stopPropagation();
    } else if (event.key==='ArrowDown' || event.key==='ArrowUp') {
      navigating.current=true;
    } else if (event.key==='Enter' && event.target.value && !navigating.current) {
      event.stopPropagation();
    }
  }
  function onBlur(event) {
    if (event.target.id===id && event.target.value && !event.relatedTarget) event.stopPropagation();
  }
  const options = useMemo(() => {
    const source = exact ? model.exactAll(elements) : model.all;
    return source.filter(d => (!parent || model.engine.parentIds.has(d.gameId)) &&
      (!allowed || allowed.has(d.gameId)) && (!onlyNormal || model.status(d.definition)==='normal') &&
      (exact || elements.every(t=>d.definition.types.includes(t)))).map(d =>
      ({ value:d.gameId, label:title(d,lang), search:d.search, d }));
  },[model,lang,parent,allowed,onlyNormal,elements,exact]);
  return <div className="dragon-picker" onKeyDownCapture={onKey} onBlurCapture={onBlur}
    onInputCapture={()=>{navigating.current=false;}}>
    <Select id={id} className="dragon-select" aria-label={label} allowClear prefix={<SearchOutlined/>}
      ref={select} open={open} onOpenChange={next=>{navigating.current=false;setOpen(next);}}
      popupMatchSelectWidth={Math.min(innerWidth-40,330)}
      placeholder={label} value={value || undefined} onChange={v=>onChange(v || null)} options={options}
      labelRender={({value})=>value && title(model.byId.get(value),lang)}
      showSearch={{filterOption:(s,o)=>o.search.includes(nameQuery(s)),
        filterSort:(a,b,{searchValue})=>{
          const q=nameQuery(searchValue);
          return q ? nameRank(a,q)-nameRank(b,q) : 0;
        }}}
      optionRender={({data:{d}})=><div className="dragon-option">
        <Picture lang={lang} d={d} key={d.gameId}/><span><b>{title(d,lang)}</b>{!parent && model.status(d.definition)==='off' && <small>不可繁育</small>}</span>
        <span className="option-types">{d.elementImages.map((src,i)=>src && <img key={i} alt={elementName(d.definition.types[i],lang,model.data)} src={src}/>)}</span>
      </div>} listHeight={294} notFoundContent="没有符合条件的龙"/>
    <FilterPicker kind="element" id={id+'-element'} options={model.types} selected={elements}
      change={setElements} {...{model,lang,exact,setExact}} count={options.length}
      onApply={()=>{select.current?.focus();setOpen(true);}}/>
  </div>;
}

function usePlans(model, id, allowed, level) {
  const [result, setResult] = useState(null);
  const idle = useRef(null);
  useEffect(() => () => {
    idle.current?.terminate();
    idle.current = null;
  }, [model]);
  const request = useMemo(() => ({model,id,allowed,level}), [model,id,allowed,level]);
  useEffect(() => {
    if (!id) return;
    let active = true, worker, timer;
    const finish = plans => { if (active) setResult({request,plans}); };
    const options = {allowed,level,limit:5};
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
        worker = idle.current || new Worker('./breeding-worker.js?v=20261227-fast1');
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
  }, [request]);
  return result?.request===request ? result.plans : undefined;
}

function Parent({id,model,lang,open}) {
  const d = model.byId.get(id);
  return <button type="button" className="parent" onClick={()=>open(d)} title={'查看 '+title(d,lang)}>
    <Picture lang={lang} key={id} d={d}/><span><b>{title(d,lang)}</b><Elements d={d} lang={lang} model={model} compact/></span>
  </button>;
}

function Children({ids,target,model,lang,open}) {
  return <table className="outcomes">
    <thead><tr><th>后代名称</th><th>属性</th><th>孵化时间</th></tr></thead>
    <tbody>{ids.map(id=>{
      const d=model.byId.get(id);
      return <tr key={id} data-dragon={id} className={id===target?'goal':''}>
        <td><button className="child" type="button" onClick={()=>open(d)}>
          <Picture lang={lang} d={d}/><span><b>{title(d,lang)}</b>{id===target && <em>目标</em>}
          {d.definition.level>0 && <small>双亲均需 {d.definition.level} 级</small>}</span>
        </button></td>
        <td><Elements d={d} lang={lang} model={model} compact/></td>
        <td>{duration(d.seconds)}</td>
      </tr>;
    })}</tbody>
  </table>;
}

function Results({plan,target,model,lang,open}) {
  const props={target,model,lang,open};
  const primary=target ? [target,...plan.normal.filter(id=>id!==target)] : plan.normal;
  const others=plan.uncertain.filter(id=>id!==target);
  return <div className="results">
    {!!primary.length && <Children ids={primary} {...props}/>}
    {!primary.length && !others.length && <p className="muted result-hint">暂无匹配的后代</p>}
    {!!others.length && <details className="more-children" open={!primary.length}>
      <summary>其他可能的后代（{others.length}）</summary>
      <Children ids={others} {...props}/>
    </details>}
  </div>;
}

function Plan({plan,index,target,model,lang,open,goPair}) {
  const [expanded,setExpanded] = useState(index===0);
  const [a,setA]=useState(plan.aId), [b,setB]=useState(plan.bId);
  const alternatives = plan.left.length>1 || plan.right.length>1;
  const max = Math.max(0,...[...plan.normal,...plan.uncertain].filter(id=>id!==target).map(id=>model.byId.get(id).seconds));
  const options = ids => ids.map(id=>({value:id,label:title(model.byId.get(id),lang)}));
  return <article className={'plan' + (expanded?' expanded':'')} data-left={a} data-right={b}>
    <div className="plan-head">
      <span className="plan-index">{index+1}</span>
      <div className="pair">
        <Parent id={a} model={model} lang={lang} open={open}/>
        <PlusOutlined className="join"/>
        <Parent id={b} model={model} lang={lang} open={open}/>
      </div>
      <button className="result-button" type="button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        <span><b>{plan.normal.length+plan.uncertain.length} 种可能的后代</b>{max>0 && <small>其他最长 {duration(max)}</small>}</span>
        <DownOutlined rotate={expanded?180:0}/>
      </button>
    </div>
    {expanded && <>
      {(a===b || alternatives) && <div className="alternate">
        {a===b && <span>需两只同名龙</span>}
        {alternatives && <span><SwapOutlined/> 同条件亲本</span>}
        {plan.left.length>1 && <Select size="small" value={a} options={options(plan.left)} aria-label="替换第一亲本" onChange={setA}/>}
        {plan.right.length>1 && <Select size="small" value={b} options={options(plan.right)} aria-label="替换第二亲本" onChange={setB}/>}
      </div>}
      <Results plan={plan} target={target} model={model} lang={lang} open={open}/>
      <div className="plan-end"><Button type="link" size="small" onClick={()=>goPair(a,b)}>查看此组合 <ArrowRightOutlined/></Button></div>
    </>}
  </article>;
}

function Recommended({target,book,model,level,allowed,open,goPair}) {
  const d=model.byId.get(target);
  const state=model.engine.status(d?.definition);
  const valid=!!d && state!=='off' && (d.definition.level||0)<=level;
  const plans=usePlans(model,valid?target:null,allowed,level);
  const lang=book.lang;
  if (!d) return <div className="blank"><Empty description="请选择目标龙"/></div>;
  return <div className="plan-layout">
    <aside className="target-info">
      <div className="between">
        <h2>{title(d,lang)}</h2>
        <FavActions book={book} dragon={d}/>
      </div>
      <Portrait key={d.gameId} d={d} lang={lang}/>
      <div className="target-facts">
        <Elements d={d} lang={lang} model={model}/>
        <div className="between"><TraitLine d={d} lang={lang}/><span><ClockCircleOutlined/> 孵化 {duration(d.seconds)}</span></div>
      </div>
      {d.definition.level>0 && <p className="attention">双亲均需达到 {d.definition.level} 级。</p>}
      {d.definition.board===2 && <p className="attention">仅限极地区域</p>}
      {!d.definition.noParent && <Button onClick={()=>goPair(target)} block>用作亲本</Button>}
    </aside>
    <div className="recommendations">
      <div className="plan-intro"><h2>推荐组合</h2></div>
      {state==='off' ? <div className="blank">
        <Empty description={d.definition.noParent?'这条龙无法通过繁育获得，也不能作为亲本。':'这条龙无法通过繁育获得，但可以用作亲本。'}/>
      </div> : !valid ? <div className="blank"><Empty description="请勾选双亲均达 15 级，查看满足等级条件的组合。"/></div>
      : plans===undefined ? <div className="blank" role="status"><Spin/> 正在查找组合…</div>
      : !plans ? <div className="blank" role="alert">未能获取组合，请重新选择。</div>
      : !plans.length ? <div className="blank"><Empty description={allowed ? '这个范围内没有匹配的亲本，试试全部亲本。' : '未找到符合当前条件的组合。'}/></div>
      : plans.map((plan,i)=><Plan key={[target,plan.aId,plan.bId,level].join('-')} plan={plan} index={i} target={target}
          model={model} lang={lang} open={open} goPair={goPair}/>)}
    </div>
  </div>;
}

function Manual({a,b,model,lang,level,allowed,open,choose}) {
  const valid=x=>x && (!allowed || allowed.has(x)) && model.engine.parentIds.has(x);
  const first=valid(a)?a:null, second=valid(b)?b:null;
  const result=useMemo(()=>first && second ? model.engine.pairResult(first,second,level) : null,[model,first,second,level]);
  const picker=(id,change,label,num)=><div className="manual-pick">
    <label htmlFor={'parent-'+num}>{label}</label>
    <DragonSelect value={id} onChange={change} model={model} lang={lang} parent allowed={allowed}
      label={'选择'+label} id={'parent-'+num}/>
    {id && <Parent model={model} lang={lang} open={open} id={id}/>}
  </div>;
  return <div className="manual">
    <div className="manual-parents">
      {picker(first,id=>choose(id,second),'第一亲本',1)}
      <Button shape="circle" aria-label="交换双亲" icon={<SwapOutlined/>} onClick={()=>choose(second,first)}/>
      {picker(second,id=>choose(first,id),'第二亲本',2)}
    </div>
    {first && first===second && <p className="attention">需两只同名龙</p>}
    {result ? <div className="manual-results">
      <h2>可能的后代 <span>{result.normal.length+result.uncertain.length} 种</span></h2>
      <Results plan={result} model={model} lang={lang} open={open}/>
    </div> : <div className="blank"><Empty description="请选择双亲"/></div>}
  </div>;
}

export default function Planner({book,model:catalog,route,navigate,open}) {
  const model=useMemo(()=>({...catalog,engine:window.createBreeder(catalog.data)}),[catalog]);
  const pair=route.name==='pair', lang=book.lang;
  const [scope,setScope]=useState('all'), [full,setFull]=useState(true);
  const [normal,setNormal]=useState(false);
  const [lastTarget,setLastTarget]=useState(route.target || 1057);
  const [lastPair,setLastPair]=useState([route.a,route.b]);
  const level=full?15:14;
  const group=book.groups.find(g=>g.id===scope);
  const allowed=useMemo(()=>scope==='fav'?new Set([...book.fav].map(Number))
    :group?new Set(group.members.map(Number)):null,[group,scope,book.fav]);
  useEffect(()=>{
    if (pair) setLastPair([route.a,route.b]);
    else if (route.target) setLastTarget(route.target);
  },[route,pair]);
  useEffect(()=>{
    if (!group && scope!=='all' && scope!=='fav') setScope('all');
  },[scope,group]);
  const selectTarget=id=>navigate('breed',id);
  const goPair=(a,b)=>navigate('pair',a,b);
  const scopeOptions=[{label:'全部亲本',value:'all'},{label:'仅用我的收藏',value:'fav'},
    ...book.groups.map(g=>({label:g.name,value:g.id}))];
  const target=model.byId.has(route.target) &&
    (!normal || model.engine.status(model.byId.get(route.target).definition)==='normal') ? route.target : null;
  return <section className="planner">
    <div className="planner-controls">
      <div className="planner-line">
        <Segmented size="large" value={pair?'pair':'breed'} aria-label="繁育模式"
          options={[{label:'目标推荐',value:'breed'},{label:'自选双亲',value:'pair'}]}
          onChange={v=>v==='pair'?goPair(...lastPair):selectTarget(lastTarget)}/>
        {!pair && <DragonSelect label="选择目标龙" id="target-dragon"
          value={target} onChange={selectTarget} lang={lang} model={model} onlyNormal={normal}/>}
        <Select className="parent-range" aria-label="可用亲本范围" value={scope} onChange={setScope} options={scopeOptions}/>
      </div>
      <div className="planner-meta">
        {!pair && <Checkbox checked={normal} onChange={e=>setNormal(e.target.checked)}>只选常规可繁育目标</Checkbox>}
        <Checkbox checked={full} onChange={e=>setFull(e.target.checked)}>双亲均达 15 级</Checkbox>
      </div>
    </div>
    {pair ? <Manual a={route.a} b={route.b} level={level} model={model} allowed={allowed} lang={lang} open={open} choose={goPair}/>
      : <Recommended target={target} book={book} model={model} level={level} allowed={allowed} open={open} goPair={goPair}/>}
  </section>;
}
