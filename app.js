/* ============================================================
   Fuel Ops Dashboard — app logic
   ============================================================ */

const CAT_COLORS = ['#ff8a3d','#3da5d9','#4ade80','#fbbf24','#f87171','#a78bfa','#f472b6','#2dd4bf','#f59e0b','#60a5fa'];
function colorFor(i){ return CAT_COLORS[i % CAT_COLORS.length]; }

const state = {
  records: [],
  standard: {},
  filtered: [],
  page: 1,
  pageSize: 25,
  sortKey: 'date',
  sortDir: 'asc',
  effSortKey: 'liter',
  effSortDir: 'desc'
};

let charts = {};

/* ---------- helpers ---------- */
function fmtInt(n){ return Math.round(n).toLocaleString('id-ID'); }
function fmtNum(n, d=1){ return n==null ? '-' : n.toLocaleString('id-ID', {minimumFractionDigits:d, maximumFractionDigits:d}); }
function uniq(arr){ return [...new Set(arr)]; }

/* ============================================================
   LOAD DATA (embedded default, or from uploaded workbook)
   ============================================================ */
function loadData(records, standard){
  state.records = records;
  state.standard = standard;
  populateCategoryFilter();
  setDateBounds();
  applyFilters();
}

function populateCategoryFilter(){
  const sel = document.getElementById('fCategory');
  sel.innerHTML = '<option value="all">Semua Kategori</option>';
  const cats = uniq(state.records.map(r=>r.prefix)).sort();
  cats.forEach(c=>{
    const opt = document.createElement('option');
    opt.value = c;
    const model = state.standard[c] ? state.standard[c].model : c;
    opt.textContent = `${c} — ${model}`;
    sel.appendChild(opt);
  });
}

function setDateBounds(){
  const dates = state.records.map(r=>r.date).sort();
  if(!dates.length) return;
  const from = dates[0], to = dates[dates.length-1];
  document.getElementById('fDateFrom').value = from;
  document.getElementById('fDateTo').value = to;
  document.getElementById('fDateFrom').min = from;
  document.getElementById('fDateFrom').max = to;
  document.getElementById('fDateTo').min = from;
  document.getElementById('fDateTo').max = to;
  const fmt = d => new Date(d+'T00:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'});
  document.getElementById('periodLabel').textContent = `${fmt(from)} – ${fmt(to)}`;
}

/* ============================================================
   FILTERING
   ============================================================ */
function applyFilters(){
  const from = document.getElementById('fDateFrom').value;
  const to = document.getElementById('fDateTo').value;
  const shift = document.getElementById('fShift').value;
  const cat = document.getElementById('fCategory').value;
  const q = document.getElementById('fSearch').value.trim().toLowerCase();

  state.filtered = state.records.filter(r=>{
    if(from && r.date < from) return false;
    if(to && r.date > to) return false;
    if(shift !== 'all' && r.shift !== shift) return false;
    if(cat !== 'all' && r.prefix !== cat) return false;
    if(q){
      const hay = `${r.unit} ${r.type} ${r.driver} ${r.fuelTruck}`.toLowerCase();
      if(!hay.includes(q)) return false;
    }
    return true;
  });

  state.page = 1;
  renderAll();
}

/* ============================================================
   RENDER: KPIs
   ============================================================ */
function sparklinePath(values, w=200, h=28){
  if(!values.length) return '';
  const max = Math.max(...values, 1), min = Math.min(...values, 0);
  const range = (max-min) || 1;
  const step = w / Math.max(1, values.length-1);
  const pts = values.map((v,i)=> `${(i*step).toFixed(1)},${(h - ((v-min)/range)*h).toFixed(1)}`);
  return pts.join(' ');
}
function sparklineSVG(values, color){
  const pts = sparklinePath(values);
  const areaPts = `0,28 ${pts} 200,28`;
  return `<svg viewBox="0 0 200 28" preserveAspectRatio="none">
    <polyline points="${areaPts}" fill="${color}22" stroke="none"/>
    <polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>
  </svg>`;
}

function animateValue(el, from, to, duration=650, decimals=0){
  if(!el) return;
  const start = performance.now();
  const diff = to - from;
  function frame(now){
    const t = Math.min(1, (now-start)/duration);
    const eased = 1 - Math.pow(1-t, 3);
    const val = from + diff*eased;
    el.textContent = decimals ? fmtNum(val, decimals) : fmtInt(val);
    if(t < 1) requestAnimationFrame(frame);
    else el.textContent = decimals ? fmtNum(to, decimals) : fmtInt(to);
  }
  requestAnimationFrame(frame);
}

function renderKPIs(){
  const data = state.filtered;
  const totalLiter = data.reduce((s,r)=>s+r.liter,0);
  const totalTx = data.length;
  const activeUnits = uniq(data.map(r=>r.unit)).length;
  const avgPerTx = totalTx ? totalLiter/totalTx : 0;
  const byDate = data.reduce((acc,r)=>{acc[r.date]=(acc[r.date]||0)+r.liter; return acc;},{});
  const dates = Object.keys(byDate).sort();
  const days = dates;
  const avgDaily = days.length ? totalLiter/days.length : 0;
  const dailySeries = dates.map(d=>byDate[d]);
  const maxDaily = Math.max(1, ...dailySeries, avgDaily*1.4);

  const byDateTx = data.reduce((acc,r)=>{acc[r.date]=(acc[r.date]||0)+1; return acc;},{});
  const txSeries = dates.map(d=>byDateTx[d]||0);

  const gaugePct = totalLiter ? 100 : 0;

  const grid = document.getElementById('kpiGrid');
  grid.innerHTML = `
    <div class="kpi-card gauge-card">
      <div class="lbl">Total Solar Terdistribusi</div>
      <div class="val"><span class="num" id="kpiTotalLiter">0</span><span class="unit">liter</span></div>
      <div class="gauge-wrap">
        <div class="gauge-track"><div class="gauge-fill" style="width:${gaugePct}%"></div></div>
        <div class="gauge-ticks"><span>0</span><span>${fmtInt(avgDaily)} L/hari rata-rata</span><span>${fmtInt(maxDaily)}</span></div>
      </div>
    </div>
    <div class="kpi-card">
      <div class="lbl">Total Transaksi</div>
      <div class="val"><span class="num" id="kpiTotalTx">0</span></div>
      <div class="delta">pengisian tercatat</div>
      <div class="spark-wrap">${sparklineSVG(txSeries, '#3da5d9')}</div>
    </div>
    <div class="kpi-card">
      <div class="lbl">Unit Aktif</div>
      <div class="val"><span class="num" id="kpiActiveUnits">0</span></div>
      <div class="delta">unit unik terisi solar</div>
    </div>
    <div class="kpi-card">
      <div class="lbl">Rata-rata / Transaksi</div>
      <div class="val"><span class="num" id="kpiAvgTx">0</span><span class="unit">L</span></div>
      <div class="delta">per pengisian</div>
    </div>
    <div class="kpi-card">
      <div class="lbl">Rata-rata Harian</div>
      <div class="val"><span class="num" id="kpiAvgDaily">0</span><span class="unit">L</span></div>
      <div class="delta">${days.length} hari tercatat</div>
      <div class="spark-wrap">${sparklineSVG(dailySeries, '#ff8a3d')}</div>
    </div>
  `;

  const prev = state.prevKpi || {};
  animateValue(document.getElementById('kpiTotalLiter'), prev.totalLiter||0, totalLiter);
  animateValue(document.getElementById('kpiTotalTx'), prev.totalTx||0, totalTx);
  animateValue(document.getElementById('kpiActiveUnits'), prev.activeUnits||0, activeUnits);
  animateValue(document.getElementById('kpiAvgTx'), prev.avgPerTx||0, avgPerTx);
  animateValue(document.getElementById('kpiAvgDaily'), prev.avgDaily||0, avgDaily);
  state.prevKpi = { totalLiter, totalTx, activeUnits, avgPerTx, avgDaily };
}

/* ============================================================
   RENDER: Charts
   ============================================================ */
function destroyChart(key){ if(charts[key]){ charts[key].destroy(); delete charts[key]; } }

function cssVar(name){ return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
function chartDefaults(){
  Chart.defaults.color = cssVar('--text-dim');
  Chart.defaults.font.family = "'Inter', sans-serif";
  Chart.defaults.font.size = 11;
}
function gridColor(){ return cssVar('--border-soft'); }

function renderDailyChart(){
  const byDate = {};
  state.filtered.forEach(r=>{
    byDate[r.date] = byDate[r.date] || {Day:0, Night:0};
    byDate[r.date][r.shift] += r.liter;
  });
  const dates = Object.keys(byDate).sort();
  const dayVals = dates.map(d=>byDate[d].Day);
  const nightVals = dates.map(d=>byDate[d].Night);
  const totals = dates.map(d=>byDate[d].Day + byDate[d].Night);
  const labels = dates.map(d=>new Date(d+'T00:00:00').toLocaleDateString('id-ID',{day:'2-digit',month:'short'}));
  const maxTotal = Math.max(1, ...totals);

  destroyChart('daily');
  charts.daily = new Chart(document.getElementById('chartDaily'), {
    type:'bar',
    data:{ labels, datasets:[
      {label:'Day', data:dayVals, backgroundColor:'#ff8a3d', borderRadius:3, stack:'s'},
      {label:'Night', data:nightVals, backgroundColor:'#3da5d9', borderRadius:3, stack:'s'}
    ]},
    options:{
      responsive:true, maintainAspectRatio:false,
      layout:{ padding:{ top:22 } },
      plugins:{
        legend:{display:false},
        tooltip:{
          mode:'index', intersect:false,
          callbacks:{
            footer: (items)=>{
              const i = items[0].dataIndex;
              return `Total: ${fmtInt(totals[i])} L`;
            }
          },
          footerFont:{ weight:'700' },
          footerColor: '#ff8a3d'
        }
      },
      scales:{
        x:{ grid:{display:false}, ticks:{maxRotation:0, autoSkip:true, maxTicksLimit:14} },
        y:{ grid:{color:gridColor()}, ticks:{callback:v=>fmtInt(v)}, suggestedMax:maxTotal*1.16 }
      }
    },
    plugins:[{
      id:'dailyTotalLabels',
      afterDatasetsDraw(chart){
        const { ctx, scales:{x, y} } = chart;
        ctx.save();
        ctx.font = "600 10.5px 'JetBrains Mono', monospace";
        ctx.fillStyle = cssVar('--text-dim');
        ctx.textAlign = 'center';
        totals.forEach((t, i)=>{
          const xPos = x.getPixelForValue(i);
          const yPos = y.getPixelForValue(t) - 8;
          ctx.fillText(fmtInt(t), xPos, yPos);
        });
        ctx.restore();
      }
    }]
  });
}

function renderShiftChart(){
  const byShift = {Day:0, Night:0};
  state.filtered.forEach(r=> byShift[r.shift] += r.liter);
  const total = byShift.Day + byShift.Night || 1;

  destroyChart('shift');
  charts.shift = new Chart(document.getElementById('chartShift'), {
    type:'doughnut',
    data:{ labels:['Day','Night'], datasets:[{ data:[byShift.Day, byShift.Night], backgroundColor:['#ff8a3d','#3da5d9'], borderWidth:0 }]},
    options:{ responsive:true, maintainAspectRatio:false, cutout:'70%', plugins:{legend:{display:false}} }
  });

  document.getElementById('legendShift').innerHTML = `
    <div class="legend-item"><span class="legend-dot" style="background:#ff8a3d"></span>Day — ${fmtInt(byShift.Day)} L (${fmtNum(byShift.Day/total*100)}%)</div>
    <div class="legend-item"><span class="legend-dot" style="background:#3da5d9"></span>Night — ${fmtInt(byShift.Night)} L (${fmtNum(byShift.Night/total*100)}%)</div>
  `;
}

function renderCategoryChart(){
  const byCat = {};
  state.filtered.forEach(r=>{ byCat[r.prefix] = (byCat[r.prefix]||0) + r.liter; });
  const sorted = Object.entries(byCat).sort((a,b)=>b[1]-a[1]).slice(0,10);
  const labels = sorted.map(([k])=> k);
  const vals = sorted.map(([,v])=>v);
  const colors = sorted.map((_,i)=>colorFor(i));

  destroyChart('category');
  charts.category = new Chart(document.getElementById('chartCategory'), {
    type:'bar',
    data:{ labels, datasets:[{ data:vals, backgroundColor:colors, borderRadius:4, barThickness:16 }]},
    options:{
      indexAxis:'y', responsive:true, maintainAspectRatio:false,
      plugins:{ legend:{display:false}, tooltip:{callbacks:{label:c=>`${fmtInt(c.parsed.x)} L`}} },
      scales:{ x:{ grid:{color:gridColor()}, ticks:{callback:v=>fmtInt(v)} }, y:{ grid:{display:false} } }
    }
  });
}

function renderTruckChart(){
  const byTruck = {};
  state.filtered.forEach(r=>{ byTruck[r.fuelTruck] = (byTruck[r.fuelTruck]||0) + r.liter; });
  const entries = Object.entries(byTruck).sort((a,b)=>b[1]-a[1]);
  const labels = entries.map(([k])=>k);
  const vals = entries.map(([,v])=>v);
  const total = vals.reduce((a,b)=>a+b,0) || 1;
  const colors = labels.map((_,i)=>colorFor(i+2));

  destroyChart('truck');
  charts.truck = new Chart(document.getElementById('chartTruck'), {
    type:'doughnut',
    data:{ labels, datasets:[{ data:vals, backgroundColor:colors, borderWidth:0 }]},
    options:{ responsive:true, maintainAspectRatio:false, cutout:'65%', plugins:{legend:{display:false}} }
  });

  document.getElementById('legendTruck').innerHTML = entries.map(([k,v],i)=>
    `<div class="legend-item"><span class="legend-dot" style="background:${colorFor(i+2)}"></span>${k} — ${fmtInt(v)} L (${fmtNum(v/total*100)}%)</div>`
  ).join('');
}

/* ============================================================
   RENDER: Efficiency table
   ============================================================ */
function computeEfficiencyRows(){
  const byCat = {};
  state.filtered.forEach(r=>{
    byCat[r.prefix] = byCat[r.prefix] || { liter:0, trips:0, ltrSum:0, ltrCount:0 };
    byCat[r.prefix].liter += r.liter;
    byCat[r.prefix].trips += 1;
    if(r.ltrHM != null){ byCat[r.prefix].ltrSum += r.ltrHM; byCat[r.prefix].ltrCount += 1; }
  });
  let rows = Object.entries(byCat).map(([prefix, v])=>{
    const std = state.standard[prefix];
    const stdVal = std ? std.standard_lhm : null;
    const model = std ? std.model : prefix;
    const actual = v.ltrCount ? v.ltrSum / v.ltrCount : null;
    const variance = (stdVal && actual != null) ? (actual - stdVal) / stdVal * 100 : null;
    let status = 'normal';
    if(variance != null){
      if(variance > 15) status = 'over';
      else if(variance < -15) status = 'under';
    }
    return { prefix, model, liter:v.liter, trips:v.trips, std:stdVal, actual, variance, status };
  });

  rows.sort((a,b)=>{
    let av = a[state.effSortKey], bv = b[state.effSortKey];
    if(av == null) av = -Infinity; if(bv == null) bv = -Infinity;
    if(typeof av === 'string') return state.effSortDir==='asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    return state.effSortDir==='asc' ? av-bv : bv-av;
  });
  return rows;
}

function renderEfficiencyTable(){
  const rows = computeEfficiencyRows();
  const maxLiter = Math.max(1, ...rows.map(r=>r.liter));
  const statusLabel = {over:'Di atas standar', under:'Di bawah standar', normal:'Sesuai standar'};

  document.getElementById('effTbody').innerHTML = rows.map(r=>`
    <tr>
      <td class="mono">${r.prefix}</td>
      <td>${r.model}</td>
      <td class="mono">
        <div class="bar-cell">
          <div class="mini-bar"><div class="mini-bar-fill" style="width:${r.liter/maxLiter*100}%"></div></div>
          ${fmtInt(r.liter)}
        </div>
      </td>
      <td class="mono">${r.trips}</td>
      <td class="mono">${r.std!=null ? fmtNum(r.std,2) : '-'}</td>
      <td class="mono">${r.actual!=null ? fmtNum(r.actual,2) : '-'}</td>
      <td class="mono">${r.variance!=null ? (r.variance>0?'+':'')+fmtNum(r.variance,1)+'%' : '-'}</td>
      <td><span class="badge ${r.status}">${statusLabel[r.status]}</span></td>
    </tr>
  `).join('') || `<tr><td colspan="8" style="text-align:center; color:var(--text-faint); padding:20px;">Tidak ada data pada filter ini</td></tr>`;
}

/* ============================================================
   RENDER: Leaderboard (top boros / top efisien)
   ============================================================ */
function avatarColor(prefix){
  const cats = uniq(state.filtered.map(r=>r.prefix)).sort();
  const idx = cats.indexOf(prefix);
  return colorFor(idx < 0 ? 0 : idx);
}

function renderLeaderboard(){
  const rows = computeEfficiencyRows().filter(r=>r.variance != null && r.trips >= 3);

  const over = [...rows].sort((a,b)=>b.variance-a.variance).slice(0,5);
  const under = [...rows].sort((a,b)=>a.variance-b.variance).slice(0,5);

  const rowHTML = (r, i, isOver) => `
    <div class="lb-row">
      <div class="lb-rank">#${i+1}</div>
      <div class="lb-avatar" style="background:${avatarColor(r.prefix)}">${r.prefix.slice(0,2)}</div>
      <div class="lb-info">
        <div class="name">${r.model}</div>
        <div class="meta">${r.prefix} · ${r.trips}x isi · ${fmtInt(r.liter)} L</div>
      </div>
      <div class="lb-value">
        <div class="num ${isOver?'pos':'neg'}">${r.variance>0?'+':''}${fmtNum(r.variance,1)}%</div>
        <div class="sub">${fmtNum(r.actual,1)} vs ${fmtNum(r.std,1)} L/HM</div>
      </div>
    </div>`;

  document.getElementById('lbOver').innerHTML = over.length
    ? over.map((r,i)=>rowHTML(r,i,true)).join('')
    : `<div class="lb-empty">Tidak ada data cukup pada filter ini</div>`;
  document.getElementById('lbUnder').innerHTML = under.length
    ? under.map((r,i)=>rowHTML(r,i,false)).join('')
    : `<div class="lb-empty">Tidak ada data cukup pada filter ini</div>`;
}

/* ============================================================
   RENDER: Heatmap (weekday x hour)
   ============================================================ */
const WEEKDAY_ID = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];

function renderHeatmap(){
  const matrix = Array.from({length:7}, ()=>Array(24).fill(0));
  state.filtered.forEach(r=>{
    if(!r.time) return;
    const hour = parseInt(r.time.slice(0,2), 10);
    const wd = new Date(r.date+'T00:00:00').getDay();
    if(!isNaN(hour)) matrix[wd][hour] += r.liter;
  });

  const max = Math.max(1, ...matrix.flat());
  const order = [1,2,3,4,5,6,0]; // Sen..Min

  let html = `<div class="heatmap-grid">`;
  html += `<div class="hm-corner"></div>`;
  for(let h=0; h<24; h++) html += `<div class="hm-hour">${h}</div>`;

  order.forEach(wd=>{
    html += `<div class="hm-day">${WEEKDAY_ID[wd]}</div>`;
    for(let h=0; h<24; h++){
      const v = matrix[wd][h];
      const alpha = v ? 0.12 + (v/max)*0.85 : 0.05;
      html += `<div class="hm-cell" style="background:rgba(255,138,61,${alpha.toFixed(2)})" title="${WEEKDAY_ID[wd]} jam ${h}:00 — ${fmtInt(v)} L"></div>`;
    }
  });
  html += `</div>`;
  html += `
    <div class="heatmap-legend">
      <span>Sepi</span>
      <div class="scale">
        ${[0.1,0.3,0.5,0.7,0.9].map(a=>`<div style="background:rgba(255,138,61,${a})"></div>`).join('')}
      </div>
      <span>Sibuk</span>
    </div>`;

  document.getElementById('heatmapWrap').innerHTML = html;
}

/* ============================================================
   RENDER: Log table (paginated)
   ============================================================ */
function renderLogTable(){
  let rows = [...state.filtered];
  rows.sort((a,b)=>{
    let av = a[state.sortKey], bv = b[state.sortKey];
    if(av == null) av = ''; if(bv == null) bv = '';
    if(typeof av === 'string') return state.sortDir==='asc' ? av.localeCompare(bv) : bv.localeCompare(av);
    return state.sortDir==='asc' ? av-bv : bv-av;
  });

  const total = rows.length;
  const totalPages = Math.max(1, Math.ceil(total / state.pageSize));
  state.page = Math.min(state.page, totalPages);
  const start = (state.page-1)*state.pageSize;
  const pageRows = rows.slice(start, start+state.pageSize);

  document.getElementById('logTbody').innerHTML = pageRows.map(r=>`
    <tr>
      <td class="mono">${r.date}</td>
      <td class="mono">${(r.time||'').slice(0,5)}</td>
      <td><span class="shift-pill ${r.shift==='Day'?'day':'night'}">${r.shift}</span></td>
      <td class="mono">${r.unit}</td>
      <td>${r.type||'-'}</td>
      <td class="mono">${fmtInt(r.liter)}</td>
      <td class="mono">${r.totalHM!=null ? fmtNum(r.totalHM,1) : '-'}</td>
      <td class="mono">${r.ltrHM!=null ? fmtNum(r.ltrHM,2) : '-'}</td>
      <td class="mono">${r.fuelTruck||'-'}</td>
      <td>${r.driver||'-'}</td>
    </tr>
  `).join('') || `<tr><td colspan="10" style="text-align:center; color:var(--text-faint); padding:20px;">Tidak ada data pada filter ini</td></tr>`;

  document.getElementById('logCount').textContent = `${fmtInt(total)} baris`;
  document.getElementById('pgInfo').textContent = `${state.page} / ${totalPages}`;
  document.getElementById('pgFirst').disabled = state.page<=1;
  document.getElementById('pgPrev').disabled = state.page<=1;
  document.getElementById('pgNext').disabled = state.page>=totalPages;
  document.getElementById('pgLast').disabled = state.page>=totalPages;
  state._totalPages = totalPages;
}

/* ============================================================
   RENDER ALL
   ============================================================ */
function renderAll(){
  const steps = [renderKPIs, renderDailyChart, renderShiftChart, renderCategoryChart, renderTruckChart, renderEfficiencyTable, renderLeaderboard, renderHeatmap, renderLogTable];
  for(const step of steps){
    try{ step(); }
    catch(err){ console.error(`renderAll: ${step.name} failed`, err); }
  }
}

/* ============================================================
   EVENTS
   ============================================================ */
['fDateFrom','fDateTo','fShift','fCategory'].forEach(id=>{
  document.getElementById(id).addEventListener('change', applyFilters);
});
document.getElementById('fSearch').addEventListener('input', ()=>{
  clearTimeout(window._searchDebounce);
  window._searchDebounce = setTimeout(applyFilters, 200);
});
document.getElementById('btnReset').addEventListener('click', ()=>{
  document.getElementById('fShift').value = 'all';
  document.getElementById('fCategory').value = 'all';
  document.getElementById('fSearch').value = '';
  setDateBounds();
  applyFilters();
});

document.querySelectorAll('#logTable thead th').forEach(th=>{
  th.addEventListener('click', ()=>{
    const k = th.dataset.k;
    if(state.sortKey === k) state.sortDir = state.sortDir==='asc' ? 'desc' : 'asc';
    else { state.sortKey = k; state.sortDir = 'asc'; }
    renderLogTable();
  });
});
document.querySelectorAll('#effTable thead th').forEach(th=>{
  th.addEventListener('click', ()=>{
    const k = th.dataset.k;
    if(state.effSortKey === k) state.effSortDir = state.effSortDir==='asc' ? 'desc' : 'asc';
    else { state.effSortKey = k; state.effSortDir = 'desc'; }
    renderEfficiencyTable();
  });
});

document.getElementById('pgFirst').addEventListener('click', ()=>{ state.page=1; renderLogTable(); });
document.getElementById('pgPrev').addEventListener('click', ()=>{ state.page=Math.max(1,state.page-1); renderLogTable(); });
document.getElementById('pgNext').addEventListener('click', ()=>{ state.page=Math.min(state._totalPages,state.page+1); renderLogTable(); });
document.getElementById('pgLast').addEventListener('click', ()=>{ state.page=state._totalPages; renderLogTable(); });

/* ============================================================
   EXCEL UPLOAD — client-side parsing with SheetJS
   ============================================================ */
function showToast(msg, kind){
  const el = document.getElementById('uploadToast');
  el.style.display = 'flex';
  el.style.borderColor = kind==='error' ? 'var(--bad)' : (kind==='ok' ? 'var(--good)' : 'var(--accent)');
  el.innerHTML = msg;
}
function hideToast(){ document.getElementById('uploadToast').style.display = 'none'; }

document.getElementById('btnUpload').addEventListener('click', ()=> document.getElementById('fileUpload').click());

document.getElementById('fileUpload').addEventListener('change', (e)=>{
  const file = e.target.files[0];
  if(!file) return;
  showToast(`Membaca <b>${file.name}</b> ...`, 'info');
  const reader = new FileReader();
  reader.onload = (ev)=>{
    try{
      const data = new Uint8Array(ev.target.result);
      const wb = XLSX.read(data, {type:'array', cellDates:true});
      const parsed = parseWorkbook(wb);
      if(!parsed.records.length){
        showToast(`File terbaca, tapi tidak ditemukan baris transaksi yang valid di sheet "Fuel Usage". Pastikan format sama seperti template asal.`, 'error');
        document.getElementById('statusDot').style.background = 'var(--bad)';
        document.getElementById('statusText').textContent = 'Gagal memuat';
        return;
      }
      const totalLiterUploaded = parsed.records.reduce((s,r)=>s+r.liter,0);
      loadData(parsed.records, parsed.standard);
      document.getElementById('statusDot').style.background = 'var(--good)';
      document.getElementById('statusText').textContent = 'Tervalidasi (upload)';
      showToast(`✅ Berhasil memuat <b>${parsed.records.length.toLocaleString('id-ID')}</b> transaksi dari <b>${file.name}</b>. Total: <b>${fmtInt(totalLiterUploaded)} L</b>.`, 'ok');
    }catch(err){
      console.error(err);
      showToast(`Gagal membaca file: ${err.message}`, 'error');
      document.getElementById('statusDot').style.background = 'var(--bad)';
      document.getElementById('statusText').textContent = 'Gagal memuat';
    }
  };
  reader.readAsArrayBuffer(file);
  e.target.value = '';
});

/* Fixed column layout matching the "Fuel Usage" sheet template
   (0-based indices, same structure as the source workbook). */
const COLS = {
  date:2, day:3, time:4, shift:5, unit:6, type:7,
  liter:9, hmBefore:10, hmAfter:11, totalHM:12,
  ltrHM:15, fuelTruck:16, prefix:27, driver:28
};

function findSheet(wb, mustInclude, mustExclude){
  const name = wb.SheetNames.find(n=>{
    const low = n.toLowerCase();
    const ok = mustInclude.every(k=>low.includes(k));
    const bad = (mustExclude||[]).some(k=>low.includes(k));
    return ok && !bad;
  });
  return name ? wb.Sheets[name] : null;
}

function excelTimeToHHMM(v){
  if(v instanceof Date){
    const h = String(v.getHours()).padStart(2,'0');
    const m = String(v.getMinutes()).padStart(2,'0');
    return `${h}:${m}:00`;
  }
  if(typeof v === 'number'){ // fraction of a day
    const totalMin = Math.round(v*24*60);
    const h = String(Math.floor(totalMin/60)).padStart(2,'0');
    const m = String(totalMin%60).padStart(2,'0');
    return `${h}:${m}:00`;
  }
  return v ? String(v) : null;
}

function toISODate(v){
  if(v instanceof Date && !isNaN(v)){
    const y=v.getFullYear(), m=String(v.getMonth()+1).padStart(2,'0'), d=String(v.getDate()).padStart(2,'0');
    return `${y}-${m}-${d}`;
  }
  return null;
}

function parseFuelUsageSheet(sheet){
  if(!sheet) return [];
  const rows = XLSX.utils.sheet_to_json(sheet, {header:1, raw:true, defval:null});
  const records = [];
  const typeByPrefix = {};

  // pass 1: collect known type-unit names per prefix
  for(const row of rows){
    const iso = toISODate(row[COLS.date]);
    if(!iso) continue;
    const liter = row[COLS.liter];
    if(typeof liter !== 'number') continue;
    const prefix = row[COLS.prefix];
    const type = row[COLS.type];
    if(prefix && type && !typeByPrefix[prefix]) typeByPrefix[prefix] = type;
  }

  for(const row of rows){
    const iso = toISODate(row[COLS.date]);
    if(!iso) continue;
    const liter = row[COLS.liter];
    if(typeof liter !== 'number' || liter <= 0) continue;

    const shiftRaw = (row[COLS.shift] || '').toString();
    const shift = shiftRaw.toLowerCase().includes('night') ? 'Night' : 'Day';
    const prefix = row[COLS.prefix] || null;

    records.push({
      date: iso,
      day: row[COLS.day] || null,
      time: excelTimeToHHMM(row[COLS.time]),
      shift,
      unit: row[COLS.unit] || null,
      type: row[COLS.type] || (prefix ? typeByPrefix[prefix] : null) || null,
      prefix,
      liter: Math.round(liter),
      hmBefore: typeof row[COLS.hmBefore]==='number' ? row[COLS.hmBefore] : null,
      hmAfter: typeof row[COLS.hmAfter]==='number' ? row[COLS.hmAfter] : null,
      totalHM: typeof row[COLS.totalHM]==='number' ? row[COLS.totalHM] : null,
      ltrHM: typeof row[COLS.ltrHM]==='number' ? Math.round(row[COLS.ltrHM]*100)/100 : null,
      fuelTruck: row[COLS.fuelTruck] || null,
      driver: row[COLS.driver] || null,
    });
  }
  return records;
}

function parseStandardSheet(sheet){
  if(!sheet) return {};
  const rows = XLSX.utils.sheet_to_json(sheet, {header:1, raw:true, defval:null});
  const standard = {};
  let headerRow = -1;
  for(let i=0;i<rows.length;i++){
    const c1 = (rows[i][1]||'').toString().toLowerCase();
    const c3 = (rows[i][3]||'').toString().toLowerCase();
    if(c1.includes('remark') && c3.includes('stndar')){ headerRow = i; break; }
  }
  if(headerRow === -1) return {};
  let blanks = 0;
  for(let i=headerRow+1; i<rows.length && blanks<2; i++){
    const prefix = rows[i][1], model = rows[i][2], std = rows[i][3];
    if(!prefix){ blanks++; continue; }
    blanks = 0;
    if(typeof std === 'number'){
      standard[prefix.toString().trim()] = { model: model ? model.toString().trim() : prefix, standard_lhm: std };
    }
  }
  return standard;
}

function parseWorkbook(wb){
  const usageSheet = findSheet(wb, ['fuel usage'], ['email']);
  const consSheet = findSheet(wb, ['fuel consumption'], ['email']);
  const records = parseFuelUsageSheet(usageSheet);
  const standard = parseStandardSheet(consSheet);
  return { records, standard };
}

/* ============================================================
   SIDEBAR NAVIGATION + SCROLL SPY
   ============================================================ */
const navLinks = document.querySelectorAll('.nav-link[data-target]');
navLinks.forEach(link=>{
  link.addEventListener('click', ()=>{
    const target = document.getElementById(link.dataset.target);
    if(target) target.scrollIntoView({behavior:'smooth', block:'start'});
    closeSidebarMobile();
  });
});

const sections = [...navLinks].map(l=>document.getElementById(l.dataset.target)).filter(Boolean);
if('IntersectionObserver' in window && sections.length){
  const spy = new IntersectionObserver((entries)=>{
    entries.forEach(entry=>{
      if(entry.isIntersecting){
        navLinks.forEach(l=>l.classList.remove('active'));
        const active = document.querySelector(`.nav-link[data-target="${entry.target.id}"]`);
        if(active) active.classList.add('active');
      }
    });
  }, { rootMargin:'-15% 0px -70% 0px', threshold:0 });
  sections.forEach(s=>spy.observe(s));
}

/* ============================================================
   MOBILE SIDEBAR TOGGLE
   ============================================================ */
const sidebarEl = document.getElementById('sidebar');
const backdropEl = document.getElementById('sidebarBackdrop');
function openSidebarMobile(){ sidebarEl.classList.add('open'); backdropEl.classList.add('open'); }
function closeSidebarMobile(){ sidebarEl.classList.remove('open'); backdropEl.classList.remove('open'); }
document.getElementById('sidebarToggle').addEventListener('click', openSidebarMobile);
backdropEl.addEventListener('click', closeSidebarMobile);

/* ============================================================
   THEME SWITCH (dark / light) — in-memory only, no storage
   ============================================================ */
function setTheme(mode){
  document.documentElement.dataset.theme = mode;
  document.getElementById('btnDark').classList.toggle('active', mode==='dark');
  document.getElementById('btnLight').classList.toggle('active', mode==='light');
  chartDefaults();
  renderAll();
}
document.getElementById('btnDark').addEventListener('click', ()=>setTheme('dark'));
document.getElementById('btnLight').addEventListener('click', ()=>setTheme('light'));

/* Upload shortcut from sidebar */
document.getElementById('navUpload').addEventListener('click', ()=>{
  document.getElementById('fileUpload').click();
  closeSidebarMobile();
});

/* ============================================================
   EXPORT LAPORAN (PDF via print)
   ============================================================ */
document.getElementById('btnExport').addEventListener('click', ()=>{
  window.print();
});

/* ============================================================
   INIT
   ============================================================ */
chartDefaults();
loadData(EMBEDDED_DATA.records, EMBEDDED_DATA.standard);
if(navLinks[0]) navLinks[0].classList.add('active');
