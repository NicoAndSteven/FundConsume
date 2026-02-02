import { useEffect, useState } from 'react';

export default function IntradayChart({ secid, color }) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    import('../utils/fundApi').then(({ fetchIntradayTrend }) => {
        fetchIntradayTrend(secid).then(d => {
            if (active) {
                setData(d);
                setLoading(false);
            }
        });
    });
    return () => { active = false; };
  }, [secid]);

  if (loading) return <div style={{ height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, color: 'var(--muted)' }}>加载中...</div>;
  if (!data || data.length === 0) return <div style={{ height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, color: 'var(--muted)' }}>暂无走势</div>;

  const width = 300;
  const height = 150;
  const padding = 20;
  const rightPadding = 50; // Add extra padding for Y-axis labels

  const prices = data.map(d => d.price);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const range = maxPrice - minPrice || 1;

  // Generate path
  const points = data.map((d, i) => {
    const x = padding + (i / (data.length - 1)) * (width - padding - rightPadding);
    // Invert Y axis
    const y = height - padding - ((d.price - minPrice) / range) * (height - 2 * padding);
    return `${x},${y}`;
  }).join(' ');

  // X Axis Labels (Time)
  const xLabels = [
    data[0].time,
    data[Math.floor(data.length / 2)].time,
    data[data.length - 1].time
  ];

  // Y Axis Labels (Price)
  const yLabels = [
      maxPrice.toFixed(2),
      (minPrice + range * 0.75).toFixed(2),
      (minPrice + range * 0.5).toFixed(2),
      (minPrice + range * 0.25).toFixed(2),
      minPrice.toFixed(2)
  ];
  
  // Calculate percentage change for baseline
  const startPrice = prices[0];
  const percentChange = ((prices[prices.length - 1] - startPrice) / startPrice) * 100;
  const isPositive = percentChange >= 0;
  const chartColor = color || (isPositive ? 'var(--success)' : 'var(--danger)');

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative', background: 'linear-gradient(to bottom, #ffffff 0%, #f9fafb 100%)', borderRadius: 12, border: '1px solid var(--border)', overflow: 'hidden' }}>
      <svg width="100%" height="100%" viewBox={`0 0 ${width} ${height}`} style={{ overflow: 'visible' }}>
        <defs>
            <linearGradient id={`gradient-${secid}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={chartColor} stopOpacity="0.2" />
                <stop offset="100%" stopColor={chartColor} stopOpacity="0" />
            </linearGradient>
        </defs>

        {/* Grid Lines */}
        {yLabels.map((_, i) => {
             const y = padding + (i / (yLabels.length - 1)) * (height - 2 * padding);
             return <line key={i} x1={padding} y1={y} x2={width - rightPadding} y2={y} stroke="var(--border)" strokeWidth="0.5" strokeDasharray="4 4" opacity="0.5" />;
        })}

        {/* Area Fill */}
        <path
            d={`${points.split(' ').map((p, i) => i === 0 ? `M${p}` : `L${p}`).join(' ')} L${width - rightPadding},${height - padding} L${padding},${height - padding} Z`}
            fill={`url(#gradient-${secid})`}
            stroke="none"
        />

        {/* Trend Line */}
        <polyline
          fill="none"
          stroke={chartColor}
          strokeWidth="2"
          points={points}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        
        {/* Current Price Indicator Line */}
        <line 
            x1={padding} 
            y1={height - padding - ((prices[prices.length-1] - minPrice) / range) * (height - 2 * padding)} 
            x2={width - rightPadding} 
            y2={height - padding - ((prices[prices.length-1] - minPrice) / range) * (height - 2 * padding)} 
            stroke={chartColor} 
            strokeWidth="0.5" 
            strokeDasharray="2 2"
            opacity="0.8"
        />

        {/* Y Axis Labels */}
        {yLabels.map((label, i) => {
            const y = padding + (i / (yLabels.length - 1)) * (height - 2 * padding);
            return <text key={i} x={width - rightPadding + 5} y={y + 3} fontSize="9" fill="var(--muted)" textAnchor="start" fontFamily="monospace">{label}</text>;
        })}

        {/* X Axis Labels */}
        {xLabels.map((label, i) => {
            const x = padding + (i / (xLabels.length - 1)) * (width - padding - rightPadding);
            const anchor = i === 0 ? 'start' : i === xLabels.length - 1 ? 'end' : 'middle';
            return <text key={i} x={x} y={height - 5} fontSize="9" fill="var(--muted)" textAnchor={anchor} fontFamily="monospace">{label}</text>;
        })}
      </svg>
      
      {/* Tooltip hint could go here */}
    </div>
  );
}