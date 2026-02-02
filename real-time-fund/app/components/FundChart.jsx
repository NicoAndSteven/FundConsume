import React, { useEffect, useState } from 'react';
import { fetchFundChartData } from '../utils/fundApi';

export default function FundChart({ code, color = 'var(--primary)' }) {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    fetchFundChartData(code).then(points => {
      if (mounted) {
        setData(points);
        setLoading(false);
      }
    });
    return () => { mounted = false; };
  }, [code]);

  if (loading || !data.length) {
    return <div style={{ height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'center' }} className="muted">Loading...</div>;
  }

  // Draw SVG Chart
  // Data is [[ts, val], ...]
  // We need to normalize values to 0-100 range for SVG
  const values = data.map(d => d[1]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  
  const width = 300; // viewBox width
  const height = 100; // viewBox height
  
  const points = values.map((v, i) => {
    const x = (i / (values.length - 1)) * width;
    const y = height - ((v - min) / range) * height * 0.8 - 10; // 10px padding
    return `${x},${y}`;
  }).join(' ');

  // Area path (close the loop)
  const areaPoints = `${points} ${width},${height} 0,${height}`;

  return (
    <div className="chart-container" style={{ height: '80px', width: '100%' }}>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%" preserveAspectRatio="none">
        <defs>
          <linearGradient id={`grad-${code}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" style={{ stopColor: color, stopOpacity: 0.2 }} />
            <stop offset="100%" style={{ stopColor: color, stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        <path d={areaPoints} fill={`url(#grad-${code})`} stroke="none" />
        <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}