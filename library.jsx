import { useMemo, useState, useEffect } from 'react';
import Button from 'antd/es/button';
import Input from 'antd/es/input';
import Modal from 'antd/es/modal';
import Checkbox from 'antd/es/checkbox';
import Popconfirm from 'antd/es/popconfirm';
import { StarFilled, StarOutlined, FolderAddOutlined, DeleteOutlined, EditOutlined, PlusOutlined, CheckOutlined } from '@ant-design/icons';

const dragonKeys = ['dragon-story-offline-favourites-v1','dragon-story-favourite-groups-v1'];
const habitatKeys = ['dragon-story-habitat-favourites-v1','dragon-story-habitat-groups-v1'];
const langKey = 'dragon-story-language-v2';
const pairsKey = 'dragon-story-favourite-pairs-v1';
const sortKey = 'dragon-story-offspring-sort-v1';
const sortMode = value => value === 'rarity' ? 'rarity' : 'time';
export const pairKey = (a,b) => a<=b ? a+'-'+b : b+'-'+a;
const clean = value => String(value || '').trim().replace(/\s+/g, ' ').slice(0, 30);

function readList(key) {
  try {
    const data = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}
function loadPairs() {
  const pairs=new Map();
  const valid=id=>Number.isSafeInteger(id) && id>0;
  for (const item of readList(pairsKey)) {
    if (!valid(item?.a) || !valid(item.b)) continue;
    const {a,b,target}=item;
    pairs.set(pairKey(a,b),{a,b,target:valid(target)?target:null});
  }
  return pairs;
}

function load([favKey,groupKey]) {
  const fav = new Set(readList(favKey).map(String));
  const groups = readList(groupKey).filter(g => typeof g?.id === 'string' && typeof g.name === 'string' && clean(g.name))
    .map(g => ({ id:g.id, name:clean(g.name),
      members: [...new Set((Array.isArray(g.members) ? g.members : []).map(String).filter(k => fav.has(k)))] }));
  let lang = 'en', offspringSort = 'time';
  try {
    if (localStorage.getItem(langKey) === 'zh') lang = 'zh';
    offspringSort = sortMode(localStorage.getItem(sortKey));
  } catch {}
  return { fav, groups, lang, offspringSort, pairs:loadPairs() };
}

export function useLibrary(notify, habitats=false) {
  const keys=habitats?habitatKeys:dragonKeys;
  const [favKey,groupKey]=keys;
  const [book, setBook] = useState(()=>load(keys));
  const [scope, setScope] = useState('all');
  const [dialog, setDialog] = useState(null);
  const { fav, groups, lang, pairs } = book;
  useEffect(() => {
    const sync = e => {
      if (e.key===pairsKey) setBook(prev=>({...prev,pairs:loadPairs()}));
      else if (e.key===sortKey) setBook(prev=>({...prev,offspringSort:sortMode(e.newValue)}));
      else if (e.key===null || [favKey, groupKey, langKey].includes(e.key)) setBook(load(keys));
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [keys]);
  const save = patch => {
    const updated = { ...book, ...patch };
    setBook(updated);
    try {
      if (patch.fav) localStorage.setItem(favKey, JSON.stringify([...updated.fav]));
      if (patch.groups) localStorage.setItem(groupKey, JSON.stringify(updated.groups));
      if (patch.lang) localStorage.setItem(langKey, updated.lang);
      if (patch.offspringSort) localStorage.setItem(sortKey, updated.offspringSort);
      if (patch.pairs) localStorage.setItem(pairsKey, JSON.stringify([...updated.pairs.values()]));
    } catch { notify.warning('浏览器无法保存，当前改动只在本页有效。'); }
  };
  const togglePair = (a,b,target) => {
    const next=new Map(pairs);
    const key=pairKey(a,b);
    if (!next.delete(key)) next.set(key,{a,b,target:target||null});
    save({pairs:next});
  };
  const toggle = key => {
    const next = new Set(fav);
    if (!next.delete(key)) {
      next.add(key);
      save({fav:next});
    } else {
      save({fav:next, groups:groups.map(g => ({...g,members:g.members.filter(x => x !== key)}))});
    }
  };
  const setMember = (id, key, member) => {
    const next = groups.map(g => g.id !== id ? g : { ...g, members:member
      ? [...new Set([...g.members, key])] : g.members.filter(k => k !== key) });
    save({groups:next, ...(member && {fav:new Set(fav).add(key)})});
  };
  const upsert = (raw, id, key) => {
    const name = clean(raw);
    if (!name) return '请输入分组名';
    if (groups.some(g => g.id !== id && g.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return '已有同名分组';
    if (id) save({groups:groups.map(g => g.id === id ? {...g, name} : g)});
    else {
      const group = { id:globalThis.crypto?.randomUUID?.() || 'group-' + Date.now(), name, members:key ? [key] : [] };
      save({groups:[...groups, group], ...(key && {fav:new Set(fav).add(key)})});
    }
    return '';
  };
  const remove = id => {
    save({groups:groups.filter(g => g.id !== id)});
    if (id === scope) setScope('fav');
  };
  const active = groups.find(g => g.id === scope);
  const allowed = useMemo(() => active ? new Set(active.members) : scope === 'fav' ? fav : null, [active, scope, fav]);
  const counts = useMemo(() => {
    const map = new Map();
    for (const g of groups) for (const k of g.members) map.set(k, (map.get(k) || 0) + 1);
    return map;
  }, [groups]);
  return { lang, setLang:lang => save({lang}), fav, groups, active, allowed, counts, pairs, togglePair,
    offspringSort:book.offspringSort, setOffspringSort:offspringSort=>save({offspringSort}),
    scope, setScope, dialog, setDialog, setMember, upsert, remove, toggle };
}

export function FavActions({book, dragon}) {
  const key = String(dragon.gameId);
  const name = book.lang==='zh' ? dragon.nameZh : dragon.name;
  const starred = book.fav.has(key), count = book.counts.get(key) || 0;
  return <div className="fav-actions">
    <button className={'favorite' + (starred ? ' on' : '')} type="button" aria-pressed={starred}
      aria-label={(starred ? '取消收藏 ' : '收藏 ') + name} title={starred ? '取消收藏' : '收藏'}
      onClick={() => book.toggle(key)}>{starred ? <StarFilled/> : <StarOutlined/>}</button>
    <button className={'favorite-group-button' + (count ? ' grouped' : '')} type="button"
      aria-label={'管理 ' + name + ' 的分组'} title={count ? '已加入 ' + count + ' 个分组' : '加入分组'}
      onClick={() => book.setDialog(dragon)}><FolderAddOutlined/>{count || null}</button>
  </div>;
}

export function GroupsDialog({book}) {
  const { dialog, groups, setDialog, setScope } = book;
  const [name, setName] = useState('');
  const [editing, edit] = useState(null);
  const [error, fail] = useState('');
  const key = dialog?.gameId ? String(dialog.gameId) : null;
  const close = () => setDialog(null);
  const reset = () => { setName(''); edit(null); fail(''); };
  const submit = () => {
    const error = book.upsert(name, editing, key);
    if (error) fail(error);
    else reset();
  };
  return <Modal title={key ? '加入收藏分组' : '管理收藏分组'} open={!!dialog} footer={null} onCancel={close}
    width={440} className="groups-dialog" centered>
    {key && <p className="muted">{book.lang==='zh' ? dialog.nameZh : dialog.name}</p>}
    <div id="favourite-group-list">
      {!key && <Button type="text" block onClick={() => {setScope('fav');close();}}>全部收藏 ({book.fav.size})</Button>}
      {!groups.length && <p className="muted">暂无分组</p>}
      {groups.map(g => <div key={g.id} className="group-row">
        {key ? <Checkbox checked={g.members.includes(key)} onChange={e => book.setMember(g.id, key, e.target.checked)}>
          {g.name} ({g.members.length})</Checkbox> :
          <Button type="text" className="group-name" onClick={() => {setScope(g.id);close();}}>{g.name} ({g.members.length})</Button>}
        <Button type="text" icon={<EditOutlined/>} aria-label={'重命名 ' + g.name}
          onClick={() => {edit(g.id);setName(g.name);fail('');}}/>
        <Popconfirm title={'删除分组“' + g.name + '”？'} description="组内条目仍会保留在收藏中。" onConfirm={() => {book.remove(g.id);reset();}}>
          <Button type="text" danger icon={<DeleteOutlined/>} aria-label={'删除 ' + g.name}/>
        </Popconfirm>
      </div>)}
    </div>
    <form className="group-form" onSubmit={e => {e.preventDefault();submit();}}>
      <Input id="favourite-group-dialog-name" aria-label="分组名称" maxLength={30} placeholder={editing ? '新名称' : '输入分组名'}
        value={name} onChange={e=>{setName(e.target.value);fail('');}} status={error?'error':undefined}/>
      <Button id="favourite-group-dialog-add" type="primary" htmlType="submit" icon={editing?<CheckOutlined/>:<PlusOutlined/>}>
        {editing?'保存':key?'新建并加入':'新建'}</Button>
      {editing && <Button onClick={reset}>取消</Button>}
    </form>
    {error && <div role="alert" className="form-error">{error}</div>}
  </Modal>;
}
