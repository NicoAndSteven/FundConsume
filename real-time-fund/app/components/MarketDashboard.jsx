
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { fetchMarketIndices, fetchSectorRankings, fetchFutures, fetchFundsBySector } from '../utils/fundApi';
import IntradayChart from './IntradayChart';

// Mapping needed to convert f12 (code) back to secid for trend API
const SECID_MAP = {
    '000001': '1.000001', // 上证
    '399001': '0.399001', // 深证
    '399006': '0.399006', // 创业板
    'NDX': '100.NDX',
    'SPX': '100.SPX',
    'DJIA': '100.DJIA',
    'HSI': '100.HSI',
    'CN00Y': '100.CN00Y',
    'GC00Y': '101.GC00Y',
    'CL00Y': '102.CL00Y',
    'USDCNH': '133.USDCNH'
};

function StatCard({ label, value, change, code, secid, type, onImport, onClick, onDelete }) {
  const isUp = change > 0;
  const isDown = change < 0;
  // China Market: Red Up, Green Down
  const colorClass = isUp ? 'up' : isDown ? 'down' : 'muted';
  const colorStyle = isUp ? 'var(--success)' : isDown ? 'var(--danger)' : 'var(--muted)';
  
  return (
    <div 
        className="glass card" 
        style={{ display: 'flex', flexDirection: 'column', padding: '20px', position: 'relative', overflow: 'hidden', cursor: 'pointer' }}
        onClick={onClick}
    >
      <div style={{ position: 'absolute', top: 0, right: 0, padding: '4px 8px', background: isUp ? 'rgba(239, 68, 68, 0.1)' : isDown ? 'rgba(34, 197, 94, 0.1)' : 'transparent', borderBottomLeftRadius: '12px' }}>
         <span style={{ fontSize: '12px', fontWeight: 'bold', color: colorStyle }}>
            {change > 0 ? '+' : ''}{change}%
         </span>
      </div>
      
      {/* Action Buttons */}
      <div style={{ position: 'absolute', bottom: 10, right: 10, display: 'flex', gap: 4 }}>
          {onDelete && (
              <button 
                className="icon-button"
                style={{ width: 24, height: 24, opacity: 0.6, color: 'var(--danger)' }}
                onClick={(e) => {
                    e.stopPropagation();
                    onDelete(secid || code);
                }}
                title="删除"
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
              </button>
          )}
          
          <button 
            className="icon-button"
            style={{ width: 24, height: 24, opacity: 0.6 }}
            onClick={(e) => {
                e.stopPropagation();
                // Prefer passing full secid if available
                onImport && onImport(secid || SECID_MAP[code] || code);
            }}
            title="添加到自选"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19"></line>
                <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
          </button>
      </div>

      <span className="muted" style={{ fontSize: '13px', marginBottom: '8px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{label}</span>
      <span style={{ fontSize: '28px', fontWeight: '800', marginBottom: '4px', color: colorStyle }}>{value}</span>
      {type === 'future' && <div style={{ fontSize: '10px', color: 'var(--muted)', marginTop: 4 }}>实时期货</div>}
    </div>
  );
}

function ChartModal({ item, onClose }) {
    if (!item) return null;
    const secid = item.secid || SECID_MAP[item.f12] || item.f12;
    const color = item.f3 > 0 ? 'var(--success)' : item.f3 < 0 ? 'var(--danger)' : 'var(--muted)';

    return (
        <motion.div 
            className="modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
        >
            <motion.div 
                className="modal card glass"
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                onClick={e => e.stopPropagation()}
            >
                <div className="title" style={{ justifyContent: 'space-between', marginBottom: 24 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span style={{ fontSize: '1.5rem' }}>{item.f14}</span>
                        <span className={`badge ${item.f3 > 0 ? 'up' : 'down'}`} style={{ fontSize: '1.2rem', padding: '4px 12px' }}>
                            {item.f3 > 0 ? '+' : ''}{item.f3}%
                        </span>
                    </div>
                    <button className="icon-button" onClick={onClose}>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M18 6L6 18M6 6l12 12" />
                        </svg>
                    </button>
                </div>
                
                <div style={{ height: 300, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                     <IntradayChart secid={secid} color={color} />
                </div>
                <div style={{ textAlign: 'center', marginTop: 10, fontSize: 12, color: 'var(--muted)' }}>
                    {item.f14} 当日分时走势
                </div>
            </motion.div>
        </motion.div>
    );
}

function SectorModal({ sector, onClose }) {
    const [funds, setFunds] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (sector) {
            setLoading(true);
            fetchFundsBySector(sector.f14).then(data => {
                setFunds(data);
                setLoading(false);
            });
        }
    }, [sector]);

    if (!sector) return null;

    return (
        <motion.div 
            className="modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
        >
            <motion.div 
                className="modal card glass"
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                onClick={e => e.stopPropagation()}
                style={{ maxHeight: '80vh', overflowY: 'auto' }}
            >
                <div className="title" style={{ justifyContent: 'space-between', marginBottom: 24, position: 'sticky', top: 0, background: '#fff', zIndex: 10, paddingBottom: 10, borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span style={{ fontSize: '1.5rem' }}>{sector.f14}</span>
                        <span className={`badge ${sector.f3 > 0 ? 'up' : 'down'}`} style={{ fontSize: '1.2rem', padding: '4px 12px' }}>
                            {sector.f3 > 0 ? '+' : ''}{sector.f3}%
                        </span>
                    </div>
                    <button className="icon-button" onClick={onClose}>
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M18 6L6 18M6 6l12 12" />
                        </svg>
                    </button>
                </div>
                
                <div style={{ marginBottom: 24 }}>
                    <p className="muted">当前板块涨跌幅为 {sector.f3}%，{sector.f3 < -1.5 ? '处于低估值区间，可能是布局良机。' : sector.f3 > 1.5 ? '涨幅较大，注意回调风险。' : '走势平稳。'}</p>
                </div>

                <h3 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 12 }}>相关基金 (前20只)</h3>
                
                {loading ? (
                    <div className="muted" style={{ textAlign: 'center', padding: 20 }}>加载相关基金中...</div>
                ) : funds.length > 0 ? (
                    <div className="list-compact">
                        {funds.map(f => (
                            <div key={f.code} className="item" style={{ marginBottom: 8 }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, overflow: 'hidden' }}>
                                    <span className="name" style={{ fontSize: '14px' }}>{f.name}</span>
                                    <span className="muted" style={{ fontSize: '12px' }}>{f.code} | {f.type}</span>
                                </div>
                                <button 
                                    className="button" 
                                    style={{ height: 32, padding: '0 12px', fontSize: 12, marginLeft: 10 }}
                                    onClick={() => {
                                        // 复制到剪贴板或者提示
                                        navigator.clipboard.writeText(f.code);
                                        alert(`基金代码 ${f.code} 已复制`);
                                    }}
                                >
                                    复制代码
                                </button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="muted" style={{ textAlign: 'center', padding: 20 }}>暂无相关基金数据</div>
                )}
            </motion.div>
        </motion.div>
    );
}

function AddMarketItemModal({ type, onClose, onAdd }) {
    const [input, setInput] = useState('');
    
    // Examples for guidance
    const examples = type === 'index' 
        ? [
            { code: '100.N225', name: '日经225' },
            { code: '100.KS11', name: '韩国KOSPI' },
            { code: '100.FCHI', name: '英国CAC40' },
            { code: '100.GDAXI', name: '德国DAX' }
          ]
        : [
            { code: '101.GC00Y', name: 'COMEX黄金' },
            { code: '102.CL00Y', name: 'NYMEX原油' },
            { code: '101.SI00Y', name: 'COMEX白银' },
            { code: '103.NG00Y', name: '天然气' }
          ];

    return (
        <motion.div 
            className="modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
        >
            <motion.div 
                className="modal card glass"
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                onClick={e => e.stopPropagation()}
            >
                <div className="title" style={{ marginBottom: 16 }}>
                    <span>添加{type === 'index' ? '全球指数' : '实时期货'}</span>
                </div>
                
                <div style={{ marginBottom: 16 }}>
                    <input 
                        className="input" 
                        value={input}
                        onChange={e => setInput(e.target.value)}
                        placeholder={`输入代码，例如：${examples[0].code}`}
                        style={{ width: '100%' }}
                    />
                </div>

                <div style={{ marginBottom: 20 }}>
                    <p className="muted" style={{ fontSize: 12, marginBottom: 8 }}>热门推荐：</p>
                    <div className="chips">
                        {examples.map(ex => (
                            <button 
                                key={ex.code}
                                className="chip"
                                onClick={() => setInput(ex.code)}
                                style={{ fontSize: 12 }}
                            >
                                {ex.name} ({ex.code})
                            </button>
                        ))}
                    </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                    <button className="button ghost" onClick={onClose}>取消</button>
                    <button 
                        className="button" 
                        onClick={() => {
                            if (input.trim()) {
                                onAdd(input.trim());
                                onClose();
                            }
                        }}
                    >
                        添加
                    </button>
                </div>
            </motion.div>
        </motion.div>
    );
}

export default function MarketDashboard({ onAddFund }) {
  const [indices, setIndices] = useState([]);
  const [sectors, setSectors] = useState([]);
  const [futures, setFutures] = useState([]);
  const [selectedSector, setSelectedSector] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null); // For Chart Modal
  const [addItemType, setAddItemType] = useState(null); // 'index' or 'future' for modal
  
  // Custom added items
  const [customIndices, setCustomIndices] = useState([]);
  const [customFutures, setCustomFutures] = useState([]);

  useEffect(() => {
    // Load custom items from local storage
    const storedIndices = JSON.parse(localStorage.getItem('market_custom_indices') || '[]');
    const storedFutures = JSON.parse(localStorage.getItem('market_custom_futures') || '[]');
    setCustomIndices(storedIndices);
    setCustomFutures(storedFutures);
  }, []);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 30000);
    return () => clearInterval(timer);
  }, [customIndices, customFutures]);

  const loadData = async () => {
    fetchMarketIndices(customIndices).then(setIndices).catch(console.error);
    fetchSectorRankings().then(setSectors).catch(console.error);
    fetchFutures(customFutures).then(setFutures).catch(console.error);
  };

  const handleAddMarketItem = (code) => {
      if (addItemType === 'index') {
          const newIndices = [...customIndices, code];
          setCustomIndices(newIndices);
          localStorage.setItem('market_custom_indices', JSON.stringify(newIndices));
      } else if (addItemType === 'future') {
          const newFutures = [...customFutures, code];
          setCustomFutures(newFutures);
          localStorage.setItem('market_custom_futures', JSON.stringify(newFutures));
      }
      // Data reload will be triggered by useEffect dependency
  };

  const handleRemoveMarketItem = (code, type) => {
      // code might be full secid or just f12.
      // We stored full secid in customIndices/Futures
      if (type === 'index') {
          const newIndices = customIndices.filter(c => c !== code && !code.endsWith(`.${c}`) && !c.endsWith(`.${code}`));
          setCustomIndices(newIndices);
          localStorage.setItem('market_custom_indices', JSON.stringify(newIndices));
      } else {
          const newFutures = customFutures.filter(c => c !== code && !code.endsWith(`.${c}`) && !c.endsWith(`.${code}`));
          setCustomFutures(newFutures);
          localStorage.setItem('market_custom_futures', JSON.stringify(newFutures));
      }
  };

  // Group indices
  // ulist.np/get returns codes without market prefix (e.g. 000001 instead of 1.000001)
  const domesticCodes = ['000001', '399001', '399006'];
  const domesticIndices = indices.filter(i => domesticCodes.includes(i.f12));
  // Global indices include default foreign ones plus any custom ones that are NOT domestic
  const globalIndices = indices.filter(i => !domesticCodes.includes(i.f12));

  // Find opportunity sectors (down more than 1.5%)
  const opportunitySectors = sectors.filter(s => s.f3 < -1.5).slice(0, 6);
  // Sort sectors
  const losers = [...sectors].sort((a, b) => a.f3 - b.f3).slice(0, 10);
  const winners = [...sectors].sort((a, b) => b.f3 - a.f3).slice(0, 10);
  const opportunities = sectors.filter(s => s.f3 < -1.5).sort((a, b) => a.f3 - b.f3);

  return (
    <motion.div 
      className="grid"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <div className="col-12">
        <h2 className="section-title">国内指数</h2>
        <div className="grid">
          {domesticIndices.map(i => (
            <div key={i.f12} className="col-4">
              <StatCard 
                label={i.f14} 
                value={i.f2} 
                change={i.f3} 
                code={i.f12}
                secid={i.secid}
                onImport={onAddFund}
                onClick={() => setSelectedItem(i)}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="col-12">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h2 className="section-title" style={{ margin: 0 }}>全球指数</h2>
            <button 
                className="button ghost" 
                style={{ fontSize: 12, padding: '4px 8px', height: 28 }}
                onClick={() => setAddItemType('index')}
            >
                + 添加指数
            </button>
        </div>
        <div className="grid">
          {globalIndices.map(i => {
            const isCustom = customIndices.includes(i.secid) || customIndices.includes(i.f12);
            return (
                <div key={i.f12} className="col-3">
                <StatCard 
                    label={i.f14} 
                    value={i.f2} 
                    change={i.f3} 
                    code={i.f12}
                    secid={i.secid}
                    onImport={onAddFund}
                    onDelete={isCustom ? (c) => handleRemoveMarketItem(c, 'index') : undefined}
                    onClick={() => setSelectedItem(i)}
                />
                </div>
            );
          })}
        </div>
      </div>

      <div className="col-12">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h2 className="section-title" style={{ margin: 0 }}>实时期货</h2>
            <button 
                className="button ghost" 
                style={{ fontSize: 12, padding: '4px 8px', height: 28 }}
                onClick={() => setAddItemType('future')}
            >
                + 添加期货
            </button>
        </div>
        <div className="grid">
           {futures.map(f => {
             const isCustom = customFutures.includes(f.secid) || customFutures.includes(f.f12);
             return (
                <div key={f.f12} className="col-3">
                <StatCard 
                    label={f.f14} 
                    value={f.f2} 
                    change={f.f3} 
                    code={f.f12}
                    secid={f.secid}
                    type="future" 
                    onImport={onAddFund}
                    onDelete={isCustom ? (c) => handleRemoveMarketItem(c, 'future') : undefined}
                    onClick={() => setSelectedItem(f)}
                />
                </div>
             );
           })}
        </div>
      </div>

      <div className="col-12">
        <h2 className="section-title">机会雷达 <span className="badge down" style={{ fontSize: '12px', verticalAlign: 'middle' }}>低估值板块</span></h2>
        {opportunities.length > 0 ? (
           <div className="grid">
             {opportunities.map(s => (
               <div key={s.f12} className="col-4">
                 <div 
                    className="glass card" 
                    style={{ padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}
                    onClick={() => setSelectedSector(s)}
                 >
                    <div>
                        <div style={{ fontWeight: 600 }}>{s.f14}</div>
                        {s.f62 && s.f62 !== 0 && (
                             <div className="muted" style={{ fontSize: '12px' }}>
                                 主力净流 {Math.abs(s.f62) >= 100000000 
                                     ? `${(s.f62 / 100000000).toFixed(2)}亿` 
                                     : `${Math.round(s.f62 / 10000)}万`}
                             </div>
                        )}
                    </div>
                    <div className="down" style={{ fontWeight: 700, fontSize: '18px' }}>
                        {s.f3}%
                    </div>
                 </div>
               </div>
             ))}
           </div>
        ) : (
            <div className="glass card muted" style={{ textAlign: 'center', padding: '40px' }}>
                当前暂无跌幅超过 1.5% 的板块，市场情绪较好。
            </div>
        )}
      </div>

        {/* Top Losers */}
        <div className="col-6">
            <div className="glass card" style={{ height: '100%' }}>
                <div className="title" style={{ marginBottom: '16px', justifyContent: 'space-between' }}>
                    <span>领跌板块</span>
                    <span className="badge down" style={{ background: 'rgba(34, 197, 94, 0.1)' }}>关注反弹</span>
                </div>
                <div className="list-compact">
                    {losers.map(s => (
                        <div 
                            key={s.f12} 
                            className="item" 
                            style={{ marginBottom: '8px', cursor: 'pointer' }}
                            onClick={() => setSelectedSector(s)}
                        >
                            <span className="name">{s.f14}</span>
                            <span className="down" style={{ fontWeight: '800' }}>{s.f3}%</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>

        {/* Top Winners */}
        <div className="col-6">
            <div className="glass card" style={{ height: '100%' }}>
                <div className="title" style={{ marginBottom: '16px', justifyContent: 'space-between' }}>
                    <span>领涨板块</span>
                    <span className="badge up" style={{ background: 'rgba(239, 68, 68, 0.1)' }}>高热度</span>
                </div>
                <div className="list-compact">
                    {winners.map(s => (
                        <div 
                            key={s.f12} 
                            className="item" 
                            style={{ marginBottom: '8px', cursor: 'pointer' }}
                            onClick={() => setSelectedSector(s)}
                        >
                            <span className="name">{s.f14}</span>
                            <span className="up" style={{ fontWeight: '800' }}>{s.f3 > 0 ? '+' : ''}{s.f3}%</span>
                        </div>
                    ))}
                </div>
            </div>
        </div>

      <AnimatePresence>
        {selectedSector && (
            <SectorModal sector={selectedSector} onClose={() => setSelectedSector(null)} />
        )}
        {selectedItem && (
            <ChartModal item={selectedItem} onClose={() => setSelectedItem(null)} />
        )}
        {addItemType && (
            <AddMarketItemModal 
                type={addItemType} 
                onClose={() => setAddItemType(null)} 
                onAdd={handleAddMarketItem} 
            />
        )}
      </AnimatePresence>
    </motion.div>
  );
}
