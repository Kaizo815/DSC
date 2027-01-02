import { useState } from 'react';
import Modal from 'antd/es/modal';
import { ArrowRightOutlined, WalletOutlined } from '@ant-design/icons';
import { Elements, ReleaseDate, title, duration } from './dragon-ui.jsx';
import { FavActions } from './library.jsx';

function HabitatPicture({d,lang,priority}) {
  const [failed,fail] = useState(false);
  return failed ? <span className="missing">暂无图片</span> :
    <img alt={title(d,lang)} src={d.image} referrerPolicy="no-referrer" decoding="async"
      loading={priority?'eager':'lazy'} fetchPriority={priority?'high':'auto'} onError={()=>fail(true)}/>;
}

function Traits({d,model,lang}) {
  const h=d.definition;
  return <div className="card-traits">
    {h.types.length ? <Elements {...{d,model,lang}}/> : <span className="muted">属性未标注</span>}
    <span className="rarity rank-3">容纳 {h.capacity} 条龙</span>
  </div>;
}

function price(h) {
  return [h.coins && h.coins.toLocaleString('en-US')+' 银币',h.gold && h.gold.toLocaleString('en-US')+' 金条']
    .filter(Boolean).join(' / ') || '未提供';
}

function Facts({h,detail=false}) {
  return <dl className="habitat-facts">
    <div><dt>储量上限</dt><dd>{h.storage.toLocaleString('en-US')}</dd></div>
    <div><dt>占地</dt><dd>{h.size} × {h.size}</dd></div>
    <div><dt>解锁等级</dt><dd>{h.level===1000?'待确认':h.level+' 级'}</dd></div>
    {detail && <>
      <div><dt>{h.base?'升级参考价':'参考价'}</dt><dd>{price(h)}</dd></div>
      {!!h.seconds && <div><dt>建造时间</dt><dd>{duration(h.seconds)}</dd></div>}
      <div><dt>区域</dt><dd>{h.board===2?'极地':'主岛'}</dd></div>
    </>}
  </dl>;
}

export function HabitatCard({d,model,book,open,latest,priority}) {
  const lang=book.lang, name=title(d,lang);
  return <article className="card habitat-card" data-id={d.gameId}>
    <div className="card-head">
      <h2><button type="button" onClick={()=>open(d)}>{name}</button></h2>
      <FavActions book={book} dragon={d}/>
    </div>
    <Traits {...{d,model,lang}}/>
    <div className="habitat-body">
      <button className="habitat-art" type="button" aria-label={'放大查看 '+name} onClick={()=>open(d)}>
        <HabitatPicture {...{d,lang,priority}}/>
      </button>
      <Facts h={d.definition}/>
    </div>
    <div className="card-foot">
      <span className="incubation"><WalletOutlined/>{d.definition.base?'升级参考价':'参考价'} {price(d.definition)}</span>
      <button className="quick-breed" type="button" onClick={()=>open(d)}>查看详情 <ArrowRightOutlined/></button>
    </div>
    <ReleaseDate {...{d,model,latest}}/>
  </article>;
}

export function HabitatDetail({d,model,book,open,close}) {
  const lang=book.lang, h=d.definition;
  const base=model.byId.get(h.base);
  const upgrades=model.all.filter(home=>home.definition.base===h.id);
  const link=(other,label)=><button type="button" key={other.gameId} className="habitat-link" onClick={()=>open(other)}>
    <span>{label}</span><b>{title(other,lang)} · {other.definition.capacity} 条龙</b><ArrowRightOutlined/>
  </button>;
  return <Modal open onCancel={close} footer={null} width={460} centered className="dragon-detail habitat-detail"
    title={<div className="between"><span>{title(d,lang)}</span><FavActions book={book} dragon={d}/></div>}>
    <div className="portrait hero-art"><HabitatPicture key={d.gameId} d={d} lang={lang} priority/></div>
    <Traits {...{d,model,lang}}/>
    <Facts h={h} detail/>
    {base && link(base,'升级自')}
    {upgrades.map(next=>link(next,'可升级为'))}
    <div className="between detail-info muted">
      <span>编号 {h.id}</span><ReleaseDate d={d} model={model} latest/>
    </div>
    <p className="muted">参考价取自游戏配置，实际售价和开放时间以游戏内为准。</p>
  </Modal>;
}
