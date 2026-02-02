
// JSONP 辅助函数
const fetchJsonp = (url, callbackName) => {
    return new Promise((resolve, reject) => {
        if (typeof window === 'undefined') {
            reject(new Error('Server side not supported'));
            return;
        }

        const script = document.createElement('script');
        // 自动生成回调名
        const cbName = callbackName || `jsonp_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        
        // 处理 URL 参数
        const hasQuery = url.includes('?');
        const separator = hasQuery ? '&' : '?';
        // 如果 URL 里已经有 cb=xxx 占位符，替换它；否则追加
        let finalUrl = url;
        if (url.includes('cb=CACHE_CB_NAME')) {
            finalUrl = url.replace('cb=CACHE_CB_NAME', `cb=${cbName}`);
        } else if (url.includes('callback=CACHE_CB_NAME')) {
            finalUrl = url.replace('callback=CACHE_CB_NAME', `callback=${cbName}`);
        } else {
             // 默认追加 cb 参数
             finalUrl = `${url}${separator}cb=${cbName}`;
        }

        // 定义全局回调
        window[cbName] = (data) => {
            delete window[cbName];
            if (document.body.contains(script)) document.body.removeChild(script);
            resolve(data);
        };

        script.src = finalUrl;
        script.onerror = () => {
            delete window[cbName];
            if (document.body.contains(script)) document.body.removeChild(script);
            reject(new Error(`JSONP load failed: ${url}`));
        };

        document.body.appendChild(script);
    });
};

// 腾讯接口识别逻辑
const getTencentPrefix = (code) => {
  if (code.startsWith('6') || code.startsWith('9')) return 'sh';
  if (code.startsWith('0') || code.startsWith('3')) return 'sz';
  if (code.startsWith('4') || code.startsWith('8')) return 'bj';
  return 'sz';
};

// 获取单个基金或指数数据（包含估值和重仓）
export const fetchFundData = async (c) => {
  // 检查是否为市场指数/期货代码 (包含点号或非6位数字)
  if (c.includes('.') || c.length !== 6) {
      return fetchMarketQuote(c);
  }

  return new Promise(async (resolve, reject) => {
    if (typeof window === 'undefined') return reject(new Error('Client only'));

    const gzUrl = `https://fundgz.1234567.com.cn/js/${c}.js?rt=${Date.now()}`;
    
    // 动态拦截并处理 jsonpgz 回调
    const scriptGz = document.createElement('script');
    scriptGz.src = gzUrl;

    const originalJsonpgz = window.jsonpgz;
    window.jsonpgz = (json) => {
      window.jsonpgz = originalJsonpgz; // 立即恢复
      if (!json || typeof json !== 'object') {
        reject(new Error('未获取到基金估值数据'));
        return;
      }
      const gszzlNum = Number(json.gszzl);
      const gzData = {
        code: json.fundcode,
        name: json.name,
        dwjz: json.dwjz,
        gsz: json.gsz,
        gztime: json.gztime,
        gszzl: Number.isFinite(gszzlNum) ? gszzlNum : json.gszzl
      };

      // 获取重仓股票列表
      const holdingsUrl = `https://fundf10.eastmoney.com/FundArchivesDatas.aspx?type=jjcc&code=${c}&topline=10&year=&month=&rt=${Date.now()}`;
      
      // 使用简单的 script 加载，因为该接口直接操作 window.apidata
      const loadSimpleScript = (src) => new Promise((res, rej) => {
          const s = document.createElement('script');
          s.src = src;
          s.onload = () => { document.body.removeChild(s); res(); };
          s.onerror = () => { document.body.removeChild(s); rej(); };
          document.body.appendChild(s);
      });

      loadSimpleScript(holdingsUrl).then(async () => {
        let holdings = [];
        const html = window.apidata?.content || '';
        const rows = html.match(/<tr[\s\S]*?<\/tr>/gi) || [];
        for (const r of rows) {
          const cells = (r.match(/<td[\s\S]*?>([\s\S]*?)<\/td>/gi) || []).map(td => td.replace(/<[^>]*>/g, '').trim());
          const codeIdx = cells.findIndex(txt => /^\d{6}$/.test(txt));
          const weightIdx = cells.findIndex(txt => /\d+(?:\.\d+)?\s*%/.test(txt));
          if (codeIdx >= 0 && weightIdx >= 0) {
            holdings.push({
              code: cells[codeIdx],
              name: cells[codeIdx + 1] || '',
              weight: cells[weightIdx],
              change: null
            });
          }
        }

        holdings = holdings.slice(0, 10);

        if (holdings.length) {
          try {
            const tencentCodes = holdings.map(h => `s_${getTencentPrefix(h.code)}${h.code}`).join(',');
            const quoteUrl = `https://qt.gtimg.cn/q=${tencentCodes}`;

            await new Promise((resQuote) => {
              const scriptQuote = document.createElement('script');
              scriptQuote.src = quoteUrl;
              scriptQuote.onload = () => {
                holdings.forEach(h => {
                  const varName = `v_s_${getTencentPrefix(h.code)}${h.code}`;
                  const dataStr = window[varName];
                  if (dataStr) {
                    const parts = dataStr.split('~');
                    // parts[5] 是涨跌幅
                    if (parts.length > 5) {
                      h.change = parseFloat(parts[5]);
                    }
                  }
                });
                if (document.body.contains(scriptQuote)) document.body.removeChild(scriptQuote);
                resQuote();
              };
              scriptQuote.onerror = () => {
                if (document.body.contains(scriptQuote)) document.body.removeChild(scriptQuote);
                resQuote();
              };
              document.body.appendChild(scriptQuote);
            });
          } catch (e) {
            console.error('获取股票涨跌幅失败', e);
          }
        }

        // 估算持仓覆盖率带来的准确度
        let totalWeight = 0;
        let weightedChange = 0;
        holdings.forEach(h => {
            const w = parseFloat(h.weight.replace('%', ''));
            if (!isNaN(w) && typeof h.change === 'number') {
                totalWeight += w;
                weightedChange += (w / 100) * h.change;
            }
        });
        
        const estPricedCoverage = totalWeight / 100;
        let estGszzl = gzData.gszzl; // 默认用官方估值
        
        resolve({ 
            ...gzData, 
            holdings,
            estGszzl: gzData.gszzl, // 暂时还是信赖官方
            estGsz: gzData.gsz,
            realtimeHoldingsChange: weightedChange,
            holdingsCoverage: estPricedCoverage
        });
      }).catch(() => resolve({ ...gzData, holdings: [] }));
    };

    scriptGz.onerror = () => {
      window.jsonpgz = originalJsonpgz;
      if (document.body.contains(scriptGz)) document.body.removeChild(scriptGz);
      reject(new Error('基金数据加载失败'));
    };

    document.body.appendChild(scriptGz);
    setTimeout(() => {
      if (document.body.contains(scriptGz)) document.body.removeChild(scriptGz);
    }, 5000);
  });
};

// 获取大盘指数 (国内 + 国外)
export const fetchMarketIndices = async (extraCodes = []) => {
    // 1.000001: 上证指数
    // 0.399001: 深证成指
    // 0.399006: 创业板指
    // 100.NDX: 纳斯达克100
    // 100.SPX: 标普500
    // 100.DJIA: 道琼斯
    // 100.HSI: 恒生指数
    let codes = [
        '1.000001', '0.399001', '0.399006', // 国内
        '100.NDX', '100.SPX', '100.DJIA', '100.HSI' // 国外
    ];
    
    if (extraCodes && extraCodes.length > 0) {
        codes = [...codes, ...extraCodes];
    }
    
    // Deduplicate
    const secids = [...new Set(codes)].join(',');

    const url = `https://push2.eastmoney.com/api/qt/ulist.np/get?invt=2&fltt=2&fields=f2,f3,f4,f12,f13,f14&secids=${secids}&_=${Date.now()}`;
    
    return fetchJsonp(url).then(data => {
        if (data?.data?.diff) {
            // Map back to original secid using f12 and f13
            return data.data.diff.map(item => {
                // f13 is market code (e.g., 100, 1, 0)
                // f12 is stock code (e.g., NDX, 000001)
                // Construct secid
                const market = item.f13 !== undefined ? item.f13 : '';
                const code = item.f12;
                return {
                    ...item,
                    secid: `${market}.${code}`
                };
            });
        }
        return [];
    }).catch(err => {
        console.error("Fetch indices failed", err);
        return [];
    });
};

// 获取行业板块排行
export const fetchSectorRankings = async () => {
    // f62: 主力净流入
    const url = `https://push2.eastmoney.com/api/qt/clist/get?pn=1&pz=200&po=1&np=1&ut=bd1d9ddb04089700cf9c27f6f7426281&fltt=2&invt=2&fid=f3&fs=m:90+t:2+f:!50&fields=f1,f2,f3,f4,f12,f13,f14,f62&_=${Date.now()}`;

    return fetchJsonp(url).then(data => {
        if (data?.data?.diff) {
            return data.data.diff;
        }
        return [];
    }).catch(err => {
        console.error("Fetch sectors failed", err);
        return [];
    });
};

// 获取期货数据
export const fetchFutures = async (extraCodes = []) => {
    // ... (comments kept) ...
    // 100.CN00Y: 富时A50
    // 101.GC00Y: COMEX黄金
    // 102.CL00Y: NYMEX原油
    // 133.USDCNH: 美元离岸人民币
    
    let codes = [
        '100.CN00Y', // 富时A50
        '101.GC00Y', // 黄金
        '102.CL00Y', // 原油
        '133.USDCNH' // 离岸人民币
    ];

    if (extraCodes && extraCodes.length > 0) {
        codes = [...codes, ...extraCodes];
    }
    
    const secids = [...new Set(codes)].join(',');

    const url = `https://push2.eastmoney.com/api/qt/ulist.np/get?invt=2&fltt=2&fields=f2,f3,f4,f12,f13,f14&secids=${secids}&_=${Date.now()}`;
    
    return fetchJsonp(url).then(data => {
        if (data?.data?.diff) {
            // Map back to original secid using f12 and f13
            return data.data.diff.map(item => {
                const market = item.f13 !== undefined ? item.f13 : '';
                const code = item.f12;
                return {
                    ...item,
                    secid: `${market}.${code}`
                };
            });
        }
        return [];
    }).catch(err => {
        console.error("Fetch futures failed", err);
        return [];
    });
};

// 获取板块下的相关基金
export const fetchFundsBySector = async (sectorName) => {
    // 使用东财的搜索接口 (支持 JSONP)
    // 注意：该接口使用 'callback' 作为回调参数名，而不是默认的 'cb'
    const encoded = encodeURIComponent(sectorName);
    const url = `https://fundsuggest.eastmoney.com/FundSearch/api/FundSearchAPI.ashx?m=1&key=${encoded}&_=${Date.now()}&callback=CACHE_CB_NAME`;

    return fetchJsonp(url).then(data => {
        if (data && data.Datas && data.Datas.length > 0) {
            // Datas 是一个列表，每一项包含 CODE, NAME, FundType 等
            // 过滤出基金类型
            return data.Datas.filter(item => item.CATEGORYDESC === '基金').map(item => ({
                code: item.CODE,
                name: item.NAME,
                type: item.FundBaseInfo ? item.FundBaseInfo.FTYPE : '未知'
            })).slice(0, 20); // 取前20个
        }
        return [];
    }).catch(err => {
        console.error("Fetch sector funds failed", err);
        return [];
    });
};
// 获取指数/期货的当日分时图数据
export const fetchIntradayTrend = async (secid) => {
    // 接口: https://push2.eastmoney.com/api/qt/stock/trends2/get
    // secid: 市场代码.股票代码 (例如 1.000001)
    // fields1: f1,f2,f3
    // fields2: f51,f53 (时间, 价格)
    // klt: 1 (1分钟)
    // iscca: 1
    const url = `https://push2.eastmoney.com/api/qt/stock/trends2/get?secid=${secid}&fields1=f1,f2,f3&fields2=f51,f53&klt=1&iscca=1&_=${Date.now()}`;

    return fetchJsonp(url).then(data => {
        if (data && data.data && data.data.trends) {
            // trends 是一个字符串数组 ["2023-01-01 09:30,3000.5", ...]
            return data.data.trends.map(item => {
                const parts = item.split(',');
                return {
                    time: parts[0].split(' ')[1], // 只取时间部分 09:30
                    price: parseFloat(parts[1])
                };
            });
        }
        return [];
    }).catch(err => {
        console.error("Fetch intraday trend failed", err);
        return [];
    });
};

// 获取单个市场指数/期货的实时数据 (用于添加到列表)
export const fetchMarketQuote = async (secid) => {
    // 复用 ulist 接口，只查一个
    const url = `https://push2.eastmoney.com/api/qt/ulist.np/get?invt=2&fltt=2&fields=f2,f3,f4,f12,f13,f14&secids=${secid}&_=${Date.now()}`;
    
    return fetchJsonp(url).then(data => {
        if (data?.data?.diff && data.data.diff.length > 0) {
            const item = data.data.diff[0];
            // 转换为类似 FundData 的格式，以便统一渲染
            return {
                code: item.f12,
                secid: secid, // 保留完整 secid 以便后续查询
                name: item.f14,
                gsz: item.f2, // 当前价格
                gszzl: item.f3, // 涨跌幅
                gztime: '实时',
                isMarket: true // 标记为市场指数/期货
            };
        }
        // 如果数据为空，可能secid有误或无数据，尝试根据f12猜测secid再试一次（对于用户手动输入的情况）
        throw new Error('未获取到数据');
    }).catch(err => {
        console.error("Fetch market quote failed", err);
        throw err;
    });
};

export const fetchFundChartData = async (code) => {
    // 使用东财的接口获取累计净值走势
    // http://fund.eastmoney.com/pingzhongdata/{code}.js
    // 该接口返回的是 JS 变量赋值
    
    // 这里为了简单和 CORS，我们尝试用 fetch 请求一个允许跨域的图片接口或者 JSON 接口
    // 东财有一个 json 接口：http://j4.dfcfw.com/charts/pic/{code}.png 是图片
    // 想要数据，可以用 https://fund.eastmoney.com/pingzhongdata/{code}.js
    
    // 由于是 Client Component，我们可以用 JSONP
    return new Promise((resolve) => {
        const url = `https://fund.eastmoney.com/pingzhongdata/${code}.js?v=${Date.now()}`;
        
        const script = document.createElement('script');
        script.src = url;
        
        // 捕获全局变量
        // Data_ACWorthTrend: 累计净值走势
        
        script.onload = () => {
             // 累计净值
            const trend = window.Data_ACWorthTrend; 
            // 格式: [[timestamp, value], ...]
            if (Array.isArray(trend)) {
                // 取最近 30 个点
                const slice = trend.slice(-30);
                resolve(slice);
            } else {
                resolve([]);
            }
            if (document.body.contains(script)) document.body.removeChild(script);
        };
        
        script.onerror = () => {
             if (document.body.contains(script)) document.body.removeChild(script);
             resolve([]);
        };
        
        document.body.appendChild(script);
    });
};
