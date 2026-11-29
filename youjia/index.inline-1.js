
/* =========================================================================
 * 数据源
 * 1. 今日油价（全国 31 省）：https://api.ruseo.cn/api/oilprice
 * 2. 历史调价数据（按省，JSONP）：东方财富数据中心 RPTA_WEB_YJ_JH
 * 3. 调价窗口：2026 年官方调价日历 + 每 10 个工作日推算
 * ========================================================================= */
var API_CURRENT = 'https://api.ruseo.cn/api/oilprice';
var API_HISTORY = 'https://datacenter-web.eastmoney.com/api/data/v1/get';

/* 2026 年官方调价窗口（历史接口异常时的兜底日历） */
var WINDOWS_2026 = [
  '2026-01-06','2026-01-20','2026-02-03','2026-02-24','2026-03-09','2026-03-23',
  '2026-04-07','2026-04-21','2026-05-08','2026-05-21','2026-06-04','2026-06-18',
  '2026-07-03','2026-07-17','2026-07-31','2026-08-14','2026-08-28','2026-09-11',
  '2026-09-24','2026-10-15','2026-10-29','2026-11-12','2026-11-26','2026-12-10','2026-12-24'
];

/* 法定节假日（调价窗口推算用，可按国务院公告增补） */
var HOLIDAYS = [
  '2026-01-01','2026-01-02','2026-01-03',
  '2026-02-16','2026-02-17','2026-02-18','2026-02-19','2026-02-20','2026-02-21','2026-02-22',
  '2026-04-04','2026-04-05','2026-04-06',
  '2026-05-01','2026-05-02','2026-05-03','2026-05-04','2026-05-05',
  '2026-06-19','2026-06-20','2026-06-21',
  '2026-09-25','2026-09-26','2026-09-27',
  '2026-10-01','2026-10-02','2026-10-03','2026-10-04','2026-10-05','2026-10-06','2026-10-07',
  '2027-01-01','2027-01-02','2027-01-03',
  '2027-02-05','2027-02-06','2027-02-07','2027-02-08','2027-02-09','2027-02-10','2027-02-11'
];

var PROVINCES = [
  '北京','天津','河北','山西','内蒙古','辽宁','吉林','黑龙江','上海','江苏','浙江','安徽',
  '福建','江西','山东','河南','湖北','湖南','广东','广西','海南','重庆','四川','贵州','云南',
  '西藏','陕西','甘肃','青海','宁夏','新疆'
];

/* ========================= 基础工具 ========================= */
function pad(n){ return n < 10 ? '0' + n : '' + n; }
function round2(n){ return Math.round(n * 100) / 100; }
function fmtDate(d){ return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function parseDate(s){ var a = s.split('-').map(Number); return new Date(a[0], a[1] - 1, a[2]); }
function weekdayCN(d){ return '星期' + '日一二三四五六'.charAt(d.getDay()); }
function signed(n){ return (n > 0 ? '+' : '') + n.toFixed(2); }
function dirOf(n){ return n > 0.004 ? 'up' : (n < -0.004 ? 'down' : 'flat'); }

var HOLIDAY_SET = {};
HOLIDAYS.forEach(function(h){ HOLIDAY_SET[h] = true; });

/* 省份名称归一化："广西壮族自治区" -> "广西" */
function normalizeProv(name){
  return String(name || '')
    .replace(/\s/g, '')
    .replace(/(特别行政区|自治区|省|市)/g, '')
    .replace(/(壮族|回族|维吾尔)/g, '');
}

/* ========================= 全局状态 ========================= */
var state = {
  prov: '新疆',
  currentAll: [],   /* 接口返回的全部省份最新价格 */
  current: null,    /* 当前省份最新价格 */
  history: [],      /* 当前省份历史调价（按时间升序） */
  priceErr: '',
  historyErr: ''
};

var TODAY = new Date();
TODAY.setHours(0, 0, 0, 0);

/* ========================= 调价窗口推算 ========================= */
function isWorkday(d){
  var w = d.getDay();
  return w !== 0 && w !== 6 && !HOLIDAY_SET[fmtDate(d)];
}
function addWorkdays(d, n){
  var c = new Date(d.getTime());
  var k = 0;
  while (k < n) {
    c.setDate(c.getDate() + 1);
    if (isWorkday(c)) k++;
  }
  return c;
}
function effectiveTime(dateStr){
  var d = parseDate(dateStr);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0);
}

var UPCOMING = [];
/* 下一次调价窗口：以接口返回的最新调价记录为锚点，按 10 个工作日动态推算 */
function buildUpcoming(){
  var now = new Date();
  var list = [];
  var latest = latestRecord();

  if (latest) {
    var anchor = parseDate(latest.date);
    anchor.setDate(anchor.getDate() - 1);   /* 生效日 -> 调价窗口日 */
    var cursor = anchor;
    var guard = 0;
    while (list.length < 4 && guard < 40) {
      if (effectiveTime(fmtDate(cursor)) > now) list.push(cursor);
      cursor = addWorkdays(cursor, 10);
      guard++;
    }
  }

  /* 历史接口不可用时，退回 2026 年官方调价日历 */
  if (!list.length) {
    list = WINDOWS_2026
      .map(parseDate)
      .filter(function(d){ return effectiveTime(fmtDate(d)) > now; });

    var last = parseDate(WINDOWS_2026[WINDOWS_2026.length - 1]);
    var g = 0;
    while (list.length < 4 && g < 40) {
      last = addWorkdays(last, 10);
      list.push(last);
      g++;
    }
  }
  UPCOMING = list.slice(0, 4);
}

var targetTime = null;
function updateCountdown(){
  buildUpcoming();
  if (!UPCOMING.length) return;
  var w = UPCOMING[0];
  targetTime = effectiveTime(fmtDate(w));

  document.getElementById('cdDate').textContent =
    w.getFullYear() + '年' + (w.getMonth() + 1) + '月' + w.getDate() + '日 24:00';

  var days = Math.max(Math.ceil((targetTime - new Date()) / 86400000), 0);
  document.getElementById('cdMeta').textContent =
    weekdayCN(w) + ' · 距今约 ' + days + ' 天 · 价格于当日 24 时起执行';

  document.getElementById('upcoming').innerHTML = UPCOMING.map(function(d, i){
    return '<li class="' + (i === 0 ? 'first' : '') + '">' +
      '<b>' + (d.getMonth() + 1) + '月' + d.getDate() + '日</b>' +
      '<span>' + weekdayCN(d) + (i === 0 ? ' · 下一轮' : '') + '</span>' +
    '</li>';
  }).join('');
}

function tick(){
  if (!targetTime) return;
  var now = new Date();
  if (targetTime - now <= 0) {
    updateCountdown();
  }
  var s = Math.max(Math.floor((targetTime - now) / 1000), 0);
  document.getElementById('tD').textContent = pad(Math.floor(s / 86400));
  document.getElementById('tH').textContent = pad(Math.floor(s % 86400 / 3600));
  document.getElementById('tM').textContent = pad(Math.floor(s % 3600 / 60));
  document.getElementById('tS').textContent = pad(s % 60);
}

/* ========================= 数据请求 ========================= */
function jsonp(url, timeout){
  return new Promise(function(resolve, reject){
    var name = '__oil_cb_' + Date.now() + Math.floor(Math.random() * 1000);
    var script = document.createElement('script');
    var timer = setTimeout(function(){ fail(new Error('timeout')); }, timeout || 12000);

    function cleanup(){
      clearTimeout(timer);
      try { delete window[name]; } catch (e) { window[name] = undefined; }
      if (script.parentNode) script.parentNode.removeChild(script);
    }
    function fail(err){ cleanup(); reject(err); }

    window[name] = function(data){ cleanup(); resolve(data); };
    script.onerror = function(){ fail(new Error('network')); };
    script.src = url + '&callback=' + name;
    document.head.appendChild(script);
  });
}

/* 今日油价：一次请求拿到全部省份 */
async function loadCurrent(){
  try {
    var res = await fetch(API_CURRENT, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var json = await res.json();
    if (json.code !== 0 || !json.data || !Array.isArray(json.data.list) || !json.data.list.length) {
      throw new Error('bad response');
    }
    /* 字段归一化，后续渲染统一使用 n92/n95/n0 */
    state.currentAll = json.data.list.map(function(it){
      return {
        regionName: it.region,
        date: it.date,
        n92: Number(it.gasoline_92),
        n92Change: Number(it.gasoline_92_chg),
        n95: Number(it.gasoline_95),
        n95Change: Number(it.gasoline_95_chg),
        n0: Number(it.diesel_0),
        n0Change: Number(it.diesel_0_chg)
      };
    });
    state.priceErr = '';
  } catch (e) {
    state.currentAll = [];
    state.priceErr = '今日油价接口请求失败';
  }
  pickCurrent();
  renderPrices();
}

function pickCurrent(){
  var prov = state.prov;
  state.current = null;
  for (var i = 0; i < state.currentAll.length; i++) {
    if (normalizeProv(state.currentAll[i].regionName) === prov) {
      state.current = state.currentAll[i];
      break;
    }
  }
}

/* 历史调价：东方财富 JSONP，按省查询 */
async function loadHistory(prov){
  state.history = [];
  state.historyErr = '';
  var filter = encodeURIComponent('(CITYNAME="' + prov + '")');
  var url = API_HISTORY +
    '?reportName=RPTA_WEB_YJ_JH&columns=ALL&sortColumns=DIM_DATE&sortTypes=-1' +
    '&pageNumber=1&pageSize=400&source=WEB&client=WEB&filter=' + filter;

  try {
    var json = await jsonp(url);
    var rows = json && json.result && json.result.data;
    if (!rows || !rows.length) throw new Error('empty');

    state.history = rows.map(function(r){
      var d92 = Number(r.ZDE92) || 0;
      return {
        date: String(r.DIM_DATE).slice(0, 10),
        d: parseDate(String(r.DIM_DATE).slice(0, 10)),
        p92: Number(r.V92) || 0,
        p95: Number(r.V95) || 0,
        p0: Number(r.V0) || 0,
        d92: d92,
        d95: Number(r.ZDE95) || 0,
        d0: Number(r.ZDE0) || 0,
        dir: dirOf(d92)
      };
    }).reverse();

    state.history = state.history.filter(function(r){ return r.p92 > 0; });
  } catch (e) {
    state.historyErr = '历史调价数据加载失败';
  }
}

/* ========================= 今日油价卡片 ========================= */
var GRADES = [
  { key: 'p92', api: 'n92', apiChg: 'n92Change', name: '92# 汽油', tag: '92#', color: '#ffb347' },
  { key: 'p95', api: 'n95', apiChg: 'n95Change', name: '95# 汽油', tag: '95#', color: '#8f88ff' },
  { key: 'p0',  api: 'n0',  apiChg: 'n0Change',  name: '0# 柴油',  tag: '0#',  color: '#38bdf8' }
];

function latestRecord(){
  return state.history.length ? state.history[state.history.length - 1] : null;
}

function priceData(){
  var row = state.current;
  if (row) {
    return {
      date: row.date,
      values: {
        p92: Number(row.n92), p95: Number(row.n95), p0: Number(row.n0),
        chg: { p92: Number(row.n92Change), p95: Number(row.n95Change), p0: Number(row.n0Change) }
      },
      source: 'api'
    };
  }
  var rec = latestRecord();
  if (rec) {
    return {
      date: rec.date,
      values: {
        p92: rec.p92, p95: rec.p95, p0: rec.p0,
        chg: { p92: rec.d92, p95: rec.d95, p0: rec.d0 }
      },
      source: 'history'
    };
  }
  return null;
}

function renderPrices(){
  var data = priceData();
  var grid = document.getElementById('priceGrid');

  grid.innerHTML = GRADES.map(function(g){
    var val = data ? data.values[g.key] : null;
    var chg = data ? data.values.chg[g.key] : null;
    var dir = chg === null || isNaN(chg) ? 'flat' : dirOf(chg);
    var text = dir === 'flat' ? '较上轮持平' :
      (dir === 'up' ? '↑ 上调 ' : '↓ 下调 ') + Math.abs(chg || 0).toFixed(2);
    var price = (val && !isNaN(val)) ? val.toFixed(2) : '--';

    return '<article class="price-card" style="--grade:' + g.color + '">' +
      '<div class="pc-head"><span class="pc-name">' + g.name + '</span>' +
      '<span class="pc-tag">' + g.tag + '</span></div>' +
      '<div class="pc-value">' + price + '<small>元/升</small></div>' +
      '<div class="pc-change ' + dir + '">' + text + (dir === 'flat' ? '' : ' 元/升') + '</div>' +
      '<div class="pc-date">' + (data ? data.date + ' 调价后价格' : '暂无数据') + '</div>' +
    '</article>';
  }).join('');

  document.getElementById('updatedAt').textContent = data ? data.date : '--';

  var box = document.getElementById('dataStatus');
  var txt = document.getElementById('statusText');
  box.classList.remove('error');
  box.querySelectorAll('.retry').forEach(function(b){ b.remove(); });

  if (state.priceErr && data && data.source === 'history') {
    txt.textContent = '今日油价接口暂不可用，已切换备用数据源（东方财富）';
  } else if (!data) {
    box.classList.add('error');
    txt.textContent = '油价数据加载失败，请检查网络后重试';
    addRetry(box);
  } else {
    txt.textContent = '数据来源：api.ruseo.cn 油价接口 · ' + state.prov + ' · ' + data.date + ' 调价后';
  }
}

function addRetry(parent){
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'retry';
  btn.textContent = '重新加载';
  btn.addEventListener('click', function(){ reloadAll(); });
  parent.appendChild(btn);
}

/* ========================= 趋势图 ========================= */
var chartBox = { w: 900, h: 340 };   /* 实际渲染尺寸随容器宽度自适应 */
var M = { l: 50, r: 16, t: 22, b: 32 };
var chartKey = 'p92';
var chartMonths = 12;
var chartPoints = [];

var SERIES_COLOR = { p92: '#ffb347', p95: '#8f88ff', p0: '#38bdf8' };
var SERIES_NAME = { p92: '92#汽油', p95: '95#汽油', p0: '0#柴油' };

/* 按容器宽度计算画布尺寸，保证手机端刻度文字清晰 */
function chartSize(){
  var wrap = document.getElementById('chartWrap');
  var w = Math.max(Math.round(wrap.clientWidth || 900), 280);
  var h = w < 560 ? 240 : (w < 820 ? 290 : 340);
  return { w: w, h: h };
}


function niceStep(range, count){
  var raw = range / count;
  var pow = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
  var norm = raw / pow;
  var step;
  if (norm <= 1) step = 1;
  else if (norm <= 2) step = 2;
  else if (norm <= 2.5) step = 2.5;
  else if (norm <= 5) step = 5;
  else step = 10;
  return step * pow;
}

function rangeData(){
  var all = state.history;
  if (!all.length) return [];
  if (!chartMonths) return all.slice();
  var from = new Date(TODAY.getTime());
  from.setMonth(from.getMonth() - chartMonths);
  var arr = all.filter(function(r){ return r.d >= from; });
  return arr.length >= 2 ? arr : all.slice(-2);
}

function renderChart(){
  var svg = document.getElementById('chart');
  var empty = document.getElementById('chartEmpty');
  var data = rangeData();

  if (data.length === 0) {
    svg.innerHTML = '';
    svg.style.display = 'none';
    empty.style.display = 'flex';
    empty.textContent = state.historyErr || '暂无趋势数据';
    document.getElementById('stats').innerHTML = '';
    return;
  }
  svg.style.display = 'block';
  empty.style.display = 'none';

  var color = SERIES_COLOR[chartKey];
  var size = chartSize();
  var W = size.w, H = size.h;
  chartBox.w = W;
  chartBox.h = H;
  var iw = W - M.l - M.r;
  var ih = H - M.t - M.b;

  var vals = data.map(function(r){ return r[chartKey]; });
  var minV = Math.min.apply(null, vals);
  var maxV = Math.max.apply(null, vals);
  if (maxV - minV < 0.02) { maxV += 0.05; minV -= 0.05; }
  var step = niceStep(maxV - minV, 4);
  var yMin = Math.floor(minV / step) * step;
  var yMax = Math.ceil(maxV / step) * step;
  if (yMax === yMin) yMax = yMin + step;

  var t0 = data[0].d.getTime();
  var t1 = data[data.length - 1].d.getTime();
  function px(t){ return t0 === t1 ? M.l + iw / 2 : M.l + (t - t0) / (t1 - t0) * iw; }
  function py(v){ return M.t + ih - (v - yMin) / (yMax - yMin) * ih; }

  var grid = '';
  for (var v = yMin; v <= yMax + 0.0001; v += step) {
    var yy = py(v);
    grid += '<line x1="' + M.l + '" y1="' + yy.toFixed(1) + '" x2="' + (M.l + iw) +
      '" y2="' + yy.toFixed(1) + '" stroke="rgba(255,255,255,.07)" stroke-width="1"/>' +
      '<text x="' + (M.l - 10) + '" y="' + (yy + 4).toFixed(1) +
      '" text-anchor="end" font-size="11" fill="#8b93b8">' + v.toFixed(2) + '</text>';
  }

  var xLabels = '';
  var tickCount = Math.min(W < 560 ? 4 : 6, data.length);
  for (var i = 0; i < tickCount; i++) {
    var idx = tickCount === 1 ? 0 : Math.round(i * (data.length - 1) / (tickCount - 1));
    var rec = data[idx];
    var xx = px(rec.d.getTime());
    var anchor = i === 0 ? 'start' : (i === tickCount - 1 ? 'end' : 'middle');
    xLabels += '<text x="' + xx.toFixed(1) + '" y="' + (H - 10) +
      '" text-anchor="' + anchor + '" font-size="11" fill="#8b93b8">' +
      rec.date.slice(2).replace(/-/g, '/') + '</text>';
  }

  chartPoints = data.map(function(r){
    return { px: px(r.d.getTime()), py: py(r[chartKey]), rec: r };
  });
  var lineD = chartPoints.map(function(p, i){
    return (i === 0 ? 'M' : 'L') + p.px.toFixed(1) + ' ' + p.py.toFixed(1);
  }).join(' ');
  var areaD = lineD + ' L' + chartPoints[chartPoints.length - 1].px.toFixed(1) + ' ' +
    (M.t + ih) + ' L' + chartPoints[0].px.toFixed(1) + ' ' + (M.t + ih) + ' Z';

  /* 点位过多时只画折线，避免拥挤 */
  var dots = data.length > 80 ? '' : chartPoints.map(function(p){
    return '<circle cx="' + p.px.toFixed(1) + '" cy="' + p.py.toFixed(1) +
      '" r="3" fill="' + color + '" stroke="rgba(10,6,28,.9)" stroke-width="1.5"/>';
  }).join('');

  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  svg.innerHTML =
    '<defs>' +
      '<linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="' + color + '" stop-opacity="0.34"/>' +
        '<stop offset="100%" stop-color="' + color + '" stop-opacity="0"/>' +
      '</linearGradient>' +
    '</defs>' +
    grid + xLabels +
    '<path d="' + areaD + '" fill="url(#areaGrad)"/>' +
    '<path d="' + lineD + '" fill="none" stroke="' + color +
      '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>' +
    dots +
    '<line id="hoverLine" x1="0" y1="' + M.t + '" x2="0" y2="' + (M.t + ih) +
      '" stroke="rgba(255,255,255,.35)" stroke-dasharray="4 4" opacity="0"/>' +
    '<circle id="hoverDot" r="5.5" fill="' + color + '" stroke="#fff" stroke-width="2" opacity="0"/>';

  document.getElementById('chartTip').style.opacity = 0;
  renderStats(data);
}

function bindChartHover(){
  var svg = document.getElementById('chart');
  var wrap = document.getElementById('chartWrap');
  var tip = document.getElementById('chartTip');

  function move(e){
    if (!chartPoints.length) return;
    var rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    var mx = (e.clientX - rect.left) / rect.width * chartBox.w;
    var best = chartPoints[0], bestD = Infinity;
    chartPoints.forEach(function(p){
      var d = Math.abs(p.px - mx);
      if (d < bestD) { bestD = d; best = p; }
    });
    if (bestD > 60) { leave(); return; }

    var line = svg.querySelector('#hoverLine');
    var dot = svg.querySelector('#hoverDot');
    if (line) {
      line.setAttribute('x1', best.px); line.setAttribute('x2', best.px);
      line.setAttribute('opacity', '1');
    }
    if (dot) {
      dot.setAttribute('cx', best.px); dot.setAttribute('cy', best.py);
      dot.setAttribute('opacity', '1');
    }

    var rec = best.rec;
    var chg = rec['d' + chartKey.slice(1)];
    var dir = dirOf(Number(chg) || 0);
    tip.innerHTML =
      '<div class="tip-date">' + rec.date + ' · ' + SERIES_NAME[chartKey] + '</div>' +
      '<b>' + rec[chartKey].toFixed(2) + '</b> 元/升 ' +
      '<span class="delta ' + dir + '">' +
        (dir === 'flat' ? '持平' : (dir === 'up' ? '↑' : '↓') + Math.abs(Number(chg) || 0).toFixed(2)) +
      '</span>';
    var tipX = best.px / chartBox.w * rect.width;
    tipX = Math.max(88, Math.min(tipX, rect.width - 88));
    tip.style.left = tipX + 'px';
    tip.style.top = (best.py / chartBox.h * rect.height) + 'px';
    tip.style.opacity = 1;
  }
  function leave(){
    tip.style.opacity = 0;
    var line = svg.querySelector('#hoverLine');
    var dot = svg.querySelector('#hoverDot');
    if (line) line.setAttribute('opacity', '0');
    if (dot) dot.setAttribute('opacity', '0');
  }
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerleave', leave);
  wrap.addEventListener('pointerleave', leave);
}

function renderStats(data){
  var vals = data.map(function(r){ return r[chartKey]; });
  var maxV = Math.max.apply(null, vals);
  var minV = Math.min.apply(null, vals);
  var maxRec = data.find(function(r){ return r[chartKey] === maxV; });
  var minRec = data.find(function(r){ return r[chartKey] === minV; });
  var net = round2(vals[vals.length - 1] - vals[0]);
  var pct = vals[0] ? net / vals[0] * 100 : 0;
  var up = 0, down = 0, flat = 0;
  data.forEach(function(r){
    if (r.dir === 'up') up++;
    else if (r.dir === 'down') down++;
    else flat++;
  });

  document.getElementById('stats').innerHTML =
    '<div class="stat"><div class="k">区间最高</div><div class="v">' + maxV.toFixed(2) +
      '<span class="s"> 元/升 · ' + maxRec.date + '</span></div></div>' +
    '<div class="stat"><div class="k">区间最低</div><div class="v">' + minV.toFixed(2) +
      '<span class="s"> 元/升 · ' + minRec.date + '</span></div></div>' +
    '<div class="stat"><div class="k">区间涨跌</div><div class="v ' + (net > 0 ? 'up' : net < 0 ? 'down' : '') + '">' +
      signed(net) + '<span class="s"> 元/升 (' + signed(pct) + '%)</span></div></div>' +
    '<div class="stat"><div class="k">调价次数</div><div class="v">' + (up + down + flat) +
      '<span class="s"> 上调 ' + up + ' · 下调 ' + down + ' · 搁浅 ' + flat + '</span></div></div>';
}

/* ========================= 历史调价表 ========================= */
var historyFilter = 'all';
var historyExpanded = false;
var PAGE_SIZE = 10;

function renderHistory(){
  var body = document.getElementById('historyBody');
  var moreBtn = document.getElementById('moreBtn');

  if (!state.history.length) {
    body.innerHTML = '<tr><td colspan="6" class="empty">' +
      (state.historyErr || '数据加载中…') + '</td></tr>';
    moreBtn.style.display = 'none';
    return;
  }

  var rows = state.history.slice().reverse().filter(function(r){
    return historyFilter === 'all' || r.dir === historyFilter;
  });

  if (!rows.length) {
    body.innerHTML = '<tr><td colspan="6" class="empty">暂无该类型调价记录</td></tr>';
    moreBtn.style.display = 'none';
    return;
  }

  var shown = historyExpanded ? rows : rows.slice(0, PAGE_SIZE);
  body.innerHTML = shown.map(function(r){
    var txt = r.dir === 'flat' ? '持平' :
      (r.dir === 'up' ? '↑ ' : '↓ ') + Math.abs(r.d92).toFixed(2);
    var label = r.dir === 'up' ? '上调' : (r.dir === 'down' ? '下调' : '搁浅');
    return '<tr>' +
      '<td>' + r.date + '</td>' +
      '<td>' + r.p92.toFixed(2) + '</td>' +
      '<td>' + r.p95.toFixed(2) + '</td>' +
      '<td>' + r.p0.toFixed(2) + '</td>' +
      '<td><span class="delta ' + r.dir + '">' + txt + '</span></td>' +
      '<td><span class="pill ' + r.dir + '">' + label + '</span></td>' +
    '</tr>';
  }).join('');

  if (rows.length <= PAGE_SIZE) {
    moreBtn.style.display = 'none';
  } else {
    moreBtn.style.display = '';
    moreBtn.textContent = historyExpanded ? '收起' : '展开全部（' + rows.length + ' 条）';
  }
}

/* ========================= 省份切换与事件 ========================= */
function initProvinceSelect(){
  var sel = document.getElementById('provSelect');
  sel.innerHTML = PROVINCES.map(function(p){
    return '<option value="' + p + '"' + (p === state.prov ? ' selected' : '') + '>' + p + '</option>';
  }).join('');
  sel.addEventListener('change', function(){
    state.prov = sel.value;
    try { localStorage.setItem('oil_prov', state.prov); } catch (e) {}
    pickCurrent();
    renderPrices();
    loadHistory(state.prov).then(function(){
      updateCountdown();
      renderChart();
      renderHistory();
    });
  });
}

document.getElementById('seriesTabs').addEventListener('click', function(e){
  var btn = e.target.closest('.tab');
  if (!btn) return;
  this.querySelectorAll('.tab').forEach(function(b){ b.classList.remove('active'); });
  btn.classList.add('active');
  chartKey = btn.dataset.key;
  renderChart();
});

document.getElementById('rangeChips').addEventListener('click', function(e){
  var btn = e.target.closest('.chip');
  if (!btn) return;
  this.querySelectorAll('.chip').forEach(function(b){ b.classList.remove('active'); });
  btn.classList.add('active');
  chartMonths = Number(btn.dataset.months);
  renderChart();
});

document.getElementById('filterChips').addEventListener('click', function(e){
  var btn = e.target.closest('.chip');
  if (!btn) return;
  this.querySelectorAll('.chip').forEach(function(b){ b.classList.remove('active'); });
  btn.classList.add('active');
  historyFilter = btn.dataset.f;
  historyExpanded = false;
  renderHistory();
});

document.getElementById('moreBtn').addEventListener('click', function(){
  historyExpanded = !historyExpanded;
  renderHistory();
});

/* ========================= 初始化 ========================= */
function reloadAll(silent){
  if (!silent) document.getElementById('statusText').textContent = '正在获取最新油价…';
  loadCurrent();
  loadHistory(state.prov).then(function(){
    updateCountdown();
    renderChart();
    renderHistory();
  });
}

(function init(){
  var saved = '';
  try { saved = localStorage.getItem('oil_prov') || ''; } catch (e) {}
  state.prov = PROVINCES.indexOf(saved) >= 0 ? saved : '新疆';

  document.getElementById('year').textContent = new Date().getFullYear();
  initProvinceSelect();
  renderPrices();
  updateCountdown();
  tick();
  setInterval(tick, 1000);
  setInterval(updateCountdown, 60000);

  /* 每 10 分钟静默刷新一次行情数据 */
  setInterval(function(){ reloadAll(true); }, 10 * 60 * 1000);
  bindChartHover();

  /* 窗口尺寸变化时重绘趋势图，保持手机/电脑下的刻度清晰 */
  var resizeTimer = null;
  window.addEventListener('resize', function(){
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function(){
      if (state.history.length) renderChart();
    }, 180);
  });

  reloadAll();
})();
