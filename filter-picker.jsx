import { useState, useEffect } from 'react';
import Button from 'antd/es/button';
import Checkbox from 'antd/es/checkbox';
import Popover from 'antd/es/popover';
import { CheckOutlined, DownOutlined, FilterOutlined } from '@ant-design/icons';
import { elementName } from './dragon-ui.jsx';

export function FilterPicker({kind,id=kind,selected,change,options,exact,setExact,model,lang,count,onApply}) {
  const isElement=kind==='element';
  const capacity=kind==='capacity';
  const noun=isElement?'属性':capacity?'容量':'稀有度';
  const empty='所有'+noun;
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    if (!open) return;
    const escape=e=>{
      if (e.key==='Escape') {
        setOpen(false);
        document.getElementById(id+'-toggle')?.focus();
      }
    };
    document.addEventListener('keydown',escape);
    return ()=>document.removeEventListener('keydown',escape);
  },[open,id]);
  const label=key=>isElement?elementName(key,lang,model.data):capacity?'容纳 '+key+' 条龙':lang==='zh'?model.ranks.get(key):key;
  const toggle=key=>change(selected.includes(key)?selected.filter(v=>v!==key):[...selected,key]);
  const active=selected.length>0;
  const shown=active?(selected.length===1?label(selected[0]):selected.length+' 种'+noun):empty;
  return <Popover trigger="click" placement="bottomRight" open={open} onOpenChange={setOpen} arrow={false}
    autoAdjustOverflow={true} destroyOnHidden content={<div className={'picker '+(isElement?'element':'rarity')+'-picker'} id={id+'-options'}>
      <div className="picker-top">
        {isElement ? <Checkbox id={id+'-exact'} checked={exact} onChange={e=>setExact(e.target.checked)}>完全匹配</Checkbox> : <strong>{noun}</strong>}
        <Button type="link" size="small" onClick={()=>change([])} disabled={!active}>清空</Button>
      </div>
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
        <Button size="small" type="primary" onClick={()=>{setOpen(false);onApply?.();}}>
          {onApply ? '查看 '+count+' 条' : '完成'}</Button></div>
    </div>}>
    <Button id={id+'-toggle'} className={'filter-button'+(active?' active':'')} aria-expanded={open}>
      {isElement && active && model.data.icons[model.data.labels[selected[0]]] ?
        <img alt="" src={model.data.icons[model.data.labels[selected[0]]]}/> : isElement && <FilterOutlined/>}
      <span>{active&&isElement&&exact?'仅 ':''}{shown}</span><DownOutlined/>
    </Button>
  </Popover>;
}
