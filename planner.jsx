import { useState, useMemo, useEffect, useRef } from 'react';
import { Button, Checkbox, Empty, Segmented, Select, Spin } from 'antd';
import { ArrowRightOutlined, DownOutlined, InfoCircleOutlined, PlusOutlined, SwapOutlined, ClockCircleOutlined } from '@ant-design/icons';
import { title, other, Elements, DragonSelect, Picture, Portrait, TraitLine, duration, elementName } from './dragon-ui.jsx';
import { FavActions } from './library.jsx';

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
        worker = idle.current || new Worker('./breeding-worker.js?v=20261227-plan1');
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

function condition(row,model,lang) {
  const component = spec => Number.isInteger(spec) ? title(model.byId.get(spec), lang)
    : spec.map(t => elementName(t,lang,model.data)).join('、');
  if (row.id===1006) return '双亲合计至少四种有效属性，或只含钻石。复合色按拆分前计数。';
  if (row.id===1023) return '指定配方为法师龙与同时含黄、绿的亲本。文档另记载双亲均含钻石。';
  if (row.rules?.length) {
    const text = row.rules.map(component).join(' ＋ ');
    if (row.rules.length > 2) return '组合属性要求为 ' + text + '。';
    return (row.exclusive ? '仅限指定亲本' : '特殊配方') + '  ' + text + '，顺序不限。';
  }
  if (row.types.length === 1) return '单色龙受双亲的有效属性数量限制。';
  return '双亲可提供目标的全部属性，同一个复合色只能保留原色或分裂一次。';
}

function Rules({model}) {
  return <details className="rules">
    <summary><InfoCircleOutlined/> 计算依据与限制</summary>
    <p>亲本资格、指定配方、孵化时间、最低等级和 {Object.keys(model.data.components).length} 种复合色拆分取自游戏配置。游戏标明不可繁育的龙不进结果池。</p>
    <p>特殊配方看双亲原属性。普通组合的复合色可保留或拆一层，情人节属性不计色。单色、四属性原钻、双钻恒龙和奥林匹斯兜底按《繁育逻辑》推算。极地区域优先使用指定配方。</p>
    <p>有繁育配置但开放状态待确认的条目单独列出。普通候选也可能受活动和服务器调整影响。结果种数不代表概率，孵化时长未计加速。</p>
    <p>每类相同条件的亲本给一组代表，可换用同条件亲本。目标龙不会被当作自己的推荐亲本。两条同名亲本需要两只实体。</p>
  </details>;
}

function Parent({id,model,lang,open}) {
  const d = model.byId.get(id);
  return <button type="button" className="parent" onClick={()=>open(d)} title={'查看 '+title(d,lang)}>
    <Picture key={id} d={d}/><span><b>{title(d,lang)}</b><Elements d={d} lang={lang} model={model} compact/></span>
  </button>;
}

function Children({ids,target,model,lang,open}) {
  const ordered = ids.includes(target) ? [target,...ids.filter(id => id!==target)] : ids;
  return <table className="outcomes">
    <thead><tr><th>后代名称</th><th>属性</th><th>孵化时间</th></tr></thead>
    <tbody>{ordered.map(id=>{
      const d=model.byId.get(id);
      return <tr key={id} data-dragon={id} className={id===target?'goal':''}>
        <td><button className="child" type="button" onClick={()=>open(d)}>
          <Picture d={d}/><span><b>{title(d,lang)}</b>{id===target && <em>目标</em>}
          <small>{other(d,lang)}{d.definition.level ? ' · 双亲均需 '+d.definition.level+' 级' : ''}</small></span>
        </button></td>
        <td><Elements d={d} lang={lang} model={model} compact/></td>
        <td>{duration(d.seconds)}</td>
      </tr>;
    })}</tbody>
  </table>;
}

function Results({plan,target,model,lang,open}) {
  const props={target,model,lang,open};
  return <div className="results">
    {!!plan.normal.length && <Children ids={plan.normal} {...props}/>}
    {!plan.normal.length && <p className="muted result-hint">当前组合没有匹配到常规候选。</p>}
    {!!plan.uncertain.length && <details className="uncertain" open={plan.uncertain.includes(target)}>
      <summary>另有 {plan.uncertain.length} 种开放状态待确认</summary>
      <Children ids={plan.uncertain} {...props}/>
    </details>}
  </div>;
}

function Plan({plan,index,target,model,lang,open,goPair}) {
  const [expanded,setExpanded] = useState(index===0);
  const [a,setA]=useState(plan.aId), [b,setB]=useState(plan.bId);
  const alternatives = plan.left.length>1 || plan.right.length>1;
  const max = Math.max(0,...plan.normal.filter(id=>id!==target).map(id=>model.byId.get(id).seconds));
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
        <span><b>{plan.normal.length} 种常规结果</b><small>{plan.uncertain.length?'另有 '+plan.uncertain.length+' 种待确认':max?'其他最长 '+duration(max):'无其他常规结果'}</small></span>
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
      <div className="plan-end"><Button type="link" size="small" onClick={()=>goPair(a,b)}>用此组合自选双亲 <ArrowRightOutlined/></Button></div>
    </>}
  </article>;
}

function Recommended({target,book,model,level,allowed,open,goPair}) {
  const d=model.byId.get(target);
  const state=model.engine.status(d?.definition);
  const valid=!!d && state!=='off' && (d.definition.level||0)<=level;
  const plans=usePlans(model,valid?target:null,allowed,level);
  const lang=book.lang;
  if (!d) return <div className="blank"><Empty description="在上方选择一条目标龙，查看推荐的双亲。"/></div>;
  return <div className="plan-layout">
    <aside className="target-info">
      <div className="between">
        <div><h2>{title(d,lang)}</h2><span className="muted">{other(d,lang)} · #{d.gameId}</span></div>
        <FavActions book={book} dragon={d}/>
      </div>
      <Portrait key={d.gameId} d={d} lang={lang}/>
      <div className="target-facts">
        <Elements d={d} lang={lang} model={model}/>
        <div className="between"><TraitLine d={d} lang={lang}/><span><ClockCircleOutlined/> 孵化 {duration(d.seconds)}</span></div>
      </div>
      {state!=='off' && <p className="condition">{condition(d.definition,model,lang)}</p>}
      {d.definition.level>0 && <p className="attention">双亲均需达到 {d.definition.level} 级。</p>}
      {d.definition.board===2 && <p className="attention">极地区域的组合需在支持对应区域的游戏版本中确认。</p>}
      {state==='uncertain' && <p className="attention">有繁育配置，活动是否开放待确认。以下仅供对照。</p>}
      {state==='off' && <p className="attention">当前游戏配置标记不可繁育获得。</p>}
      {!d.definition.noParent && <Button onClick={()=>goPair(target)} block>用作亲本</Button>}
    </aside>
    <div className="recommendations">
      <div className="plan-intro"><h2>推荐组合</h2><p>先选其他结果少的组合，再比较待确认种数、孵化时间和亲本获取难度。</p></div>
      {state==='off' ? <div className="blank">
        <Empty description={d.definition.noParent?'这条龙无法通过繁育获得，也不能作为亲本。':'这条龙无法通过繁育获得，但可以用作亲本。'}/>
      </div> : !valid ? <div className="blank"><Empty description="请勾选双亲均达 15 级，查看满足等级条件的组合。"/></div>
      : plans===undefined ? <div className="blank" role="status"><Spin/> 正在比较可用亲本…</div>
      : !plans ? <div className="blank" role="alert">计算未完成，请重新选择目标龙。</div>
      : !plans.length ? <div className="blank"><Empty description={allowed ? '这个范围内没有匹配的亲本，试试全部亲本。' : '未找到符合当前条件的组合。'}/></div>
      : plans.map((plan,i)=><Plan key={[target,plan.aId,plan.bId,level].join('-')} plan={plan} index={i} target={target}
          model={model} lang={lang} open={open} goPair={goPair}/>)}
    </div>
  </div>;
}

function Manual({a,b,model,lang,level,allowed,open,choose}) {
  const valid=x=>x && (!allowed || allowed.has(x)) && model.engine.parents.some(r=>r.id===x);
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
    {first && first===second && <p className="attention">同名组合需要两只实体龙。</p>}
    {result ? <div className="manual-results">
      <h2>可能的后代 <span>{result.normal.length} 种常规结果 · {result.uncertain.length} 种待确认</span></h2>
      <Results plan={result} model={model} lang={lang} open={open}/>
    </div> : <div className="blank"><Empty description="选好两条亲本后，就会列出所有匹配的后代。"/></div>}
  </div>;
}

export default function Planner({book,model,route,navigate,open}) {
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
        {!pair && <DragonSelect label="选择目标龙，支持中英文名或编号" id="target-dragon"
          value={target} onChange={selectTarget} lang={lang} model={model} onlyNormal={normal}/>}
        <Select className="parent-range" aria-label="可用亲本范围" value={scope} onChange={setScope} options={scopeOptions}/>
      </div>
      <div className="planner-meta">
        {!pair && <Checkbox checked={normal} onChange={e=>setNormal(e.target.checked)}>只选常规可繁育目标</Checkbox>}
        <Checkbox checked={full} onChange={e=>setFull(e.target.checked)}>双亲均达 15 级</Checkbox>
        <span>按配置推算，不能据此计算成功率</span>
      </div>
    </div>
    {pair ? <Manual a={route.a} b={route.b} level={level} model={model} allowed={allowed} lang={lang} open={open} choose={goPair}/>
      : <Recommended target={target} book={book} model={model} level={level} allowed={allowed} open={open} goPair={goPair}/>}
    <Rules model={model}/>
  </section>;
}
