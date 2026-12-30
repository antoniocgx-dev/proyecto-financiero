/* =========================================================
   Libro de caja
   Capital, ingresos y gastos diarios; resúmenes semanales y
   mensuales; límites y metas semanales con objetivo diario.
   ========================================================= */

const CLAVE = 'libro-caja-v1';
const CAT_GASTO_DEF = ['Comida', 'Transporte', 'Renta', 'Servicios', 'Ocio', 'Salud', 'Compras', 'Otros'];
const CAT_INGRESO = ['Sueldo', 'Ventas', 'Honorarios', 'Otros ingresos'];
const PALETA = ['#d4a34a', '#5b8fd6', '#2fbf8f', '#e0654a', '#a78bfa', '#38bdf8', '#f59e0b', '#94a3b8', '#f472b6', '#84cc16'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS_LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DIAS_CORTOS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const INICIO_TIEMPO = '0000-01-01';

/* ---------- Utilidades ---------- */

const $ = id => document.getElementById(id);
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const desdeIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const sumarDias = (s, n) => { const d = desdeIso(s); d.setDate(d.getDate() + n); return iso(d); };
const hoy = () => iso(new Date());
const esFecha = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const idNuevo = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const numDef = (x, def) => (x === null || x === undefined || x === '' || !Number.isFinite(Number(x))) ? def : Number(x);
const rango = (a, b) => { const out = []; for (let f = a; f <= b; f = sumarDias(f, 1)) out.push(f); return out; };
const lunesDe = f => { const d = desdeIso(f); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d); };
const mx = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(Math.round(n || 0));
const mx2 = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0);
const pct = (x, dec = 0) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(dec)}%`;
const escapar = t => {
  const d = document.createElement('div');
  d.textContent = t ?? '';
  return d.innerHTML.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};
const fechaLarga = f => {
  const d = desdeIso(f);
  return `${DIAS_LARGOS[(d.getDay() + 6) % 7]} ${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`;
};
const mesDeIso = f => f.slice(0, 7);
// Versión corta para celdas pequeñas: +$5.7k, −$114
const mxCorto = n => {
  const a = Math.abs(n || 0);
  const txt = a >= 1000 ? `${(a / 1000).toFixed(a >= 10000 ? 0 : 1).replace(/\.0$/, '')}k` : `${Math.round(a)}`;
  return `${n < 0 ? '−' : '+'}$${txt}`;
};
const ultimoDia = (anio, mes) => new Date(anio, mes + 1, 0).getDate();

/* ---------- Estado ---------- */

let estado = cargar();
let vista = 'panel';
let fechaAbierta = null;
let semanaSel = lunesDe(hoy());
let calSel = { anio: new Date().getFullYear(), mes: new Date().getMonth() };
let resSel = { tipo: 'semana', lunes: lunesDe(hoy()), anio: new Date().getFullYear(), mes: new Date().getMonth() };
let graficas = {};
let timerToast = null;

function cargar() {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE));
    if (d && typeof d === 'object') return normalizar(d);
  } catch (e) { /* empezamos limpio */ }
  return normalizar({});
}

function movimientoValido(m) {
  return m && esFecha(m.fecha) && (m.tipo === 'ingreso' || m.tipo === 'gasto') && Number.isFinite(Number(m.monto)) && Number(m.monto) > 0;
}

function normalizar(d) {
  const movimientos = (Array.isArray(d.movimientos) ? d.movimientos : [])
    .filter(movimientoValido)
    .map(m => ({
      id: String(m.id || idNuevo()),
      fecha: m.fecha,
      tipo: m.tipo,
      monto: Math.round(Number(m.monto) * 100) / 100,
      categoria: String(m.categoria || 'Otros').slice(0, 30),
      nota: String(m.nota || '').slice(0, 80),
      recKey: m.recKey || null
    }));
  const catGasto = Array.isArray(d.catGasto) && d.catGasto.length
    ? d.catGasto.map(c => String(c).slice(0, 30))
    : CAT_GASTO_DEF.slice();
  return {
    nombre: String(d.nombre || '').trim().slice(0, 40),
    ajustes: (Array.isArray(d.ajustes) ? d.ajustes : [])
      .filter(a => a && esFecha(a.fecha) && Number.isFinite(Number(a.monto)) && Number(a.monto) !== 0)
      .map(a => ({ id: String(a.id || idNuevo()), fecha: a.fecha, monto: Math.round(Number(a.monto) * 100) / 100 })),
    planeados: (Array.isArray(d.planeados) ? d.planeados : [])
      .filter(p => p && typeof p.nombre === 'string' && p.nombre.trim() && Number(p.monto) > 0 && esFecha(p.fecha))
      .map(p => ({
        id: String(p.id || idNuevo()),
        nombre: p.nombre.trim().slice(0, 60),
        monto: Math.round(Number(p.monto) * 100) / 100,
        fecha: p.fecha,
        categoria: String(p.categoria || 'Otros').slice(0, 30)
      })),
    reserva: Math.max(0, numDef(d.reserva, 0)),
    capitalInicial: numDef(d.capitalInicial, 0),
    movimientos,
    recurrentes: Array.isArray(d.recurrentes) ? d.recurrentes : [],
    semanas: d.semanas && typeof d.semanas === 'object' ? d.semanas : {},
    meta: {
      gasto: numDef(d.meta && d.meta.gasto, 3000),
      ingreso: numDef(d.meta && d.meta.ingreso, 3000)
    },
    catGasto
  };
}

function guardar() {
  localStorage.setItem(CLAVE, JSON.stringify(estado));
}

/* ---------- Cálculos base ---------- */

function sumas(desde, hasta, tipo = null) {
  let total = 0;
  for (const m of estado.movimientos) {
    if (m.fecha >= desde && m.fecha <= hasta && (!tipo || m.tipo === tipo)) total += m.monto;
  }
  return total;
}

// Ajustes de capital (editar capital total): cambian el saldo desde su fecha,
// pero no son ingresos ni gastos, así que no alteran semanas, meses ni resúmenes.
function ajustesHasta(f) {
  let total = 0;
  for (const a of estado.ajustes) if (a.fecha <= f) total += a.monto;
  return total;
}

function ajusteDia(f) {
  let total = 0;
  for (const a of estado.ajustes) if (a.fecha === f) total += a.monto;
  return total;
}

// Capital al cierre del día f
function saldoAl(f) {
  return estado.capitalInicial + sumas(INICIO_TIEMPO, f, 'ingreso') - sumas(INICIO_TIEMPO, f, 'gasto') + ajustesHasta(f);
}

function netoDia(f) {
  return sumas(f, f, 'ingreso') - sumas(f, f, 'gasto');
}

// Ganancia real del día f (solo movimientos; el ajuste de capital no cuenta)
function deltaDia(f) {
  const prev = saldoAl(sumarDias(f, -1));
  const cur = saldoAl(f);
  const diff = netoDia(f);
  return { diff, cur, prev, pct: prev !== 0 ? (diff / Math.abs(prev)) * 100 : null };
}

function porCategoria(desde, hasta, tipo) {
  const out = {};
  for (const m of estado.movimientos) {
    if (m.fecha >= desde && m.fecha <= hasta && m.tipo === tipo) {
      out[m.categoria] = (out[m.categoria] || 0) + m.monto;
    }
  }
  return out;
}

function periodoMes(anio, mes) {
  return {
    ini: `${anio}-${pad(mes + 1)}-01`,
    fin: `${anio}-${pad(mes + 1)}-${pad(ultimoDia(anio, mes))}`
  };
}

function mesAnterior(anio, mes) {
  return mes === 0 ? { anio: anio - 1, mes: 11 } : { anio, mes: mes - 1 };
}

/* ---------- Recurrentes: se materializan una vez por mes ---------- */

function materializarRecurrentes() {
  const h = hoy();
  const [hy, hm] = h.split('-').map(Number);
  let cambio = false;
  for (const r of estado.recurrentes) {
    if (!esFecha(r.desde)) continue;
    const [y0, m0] = r.desde.split('-').map(Number);
    // Recorre cada mes desde el inicio de la regla hasta el mes actual (incluido)
    let y = y0;
    let mm = m0 - 1; // 0-based
    while (y < hy || (y === hy && mm <= hm - 1)) {
      const dia = Math.min(r.dia, ultimoDia(y, mm));
      const fecha = `${y}-${pad(mm + 1)}-${pad(dia)}`;
      const key = `${r.id}|${fecha}`;
      const yaExiste = estado.movimientos.some(m => m.recKey === key);
      const omitido = (r.omitidos || []).includes(fecha);
      if (fecha >= r.desde && fecha <= h && !yaExiste && !omitido) {
        estado.movimientos.push({
          id: idNuevo(), fecha, tipo: r.tipo, monto: r.monto,
          categoria: r.categoria, nota: r.nota, recKey: key
        });
        cambio = true;
      }
      mm++;
      if (mm === 12) { mm = 0; y++; }
    }
  }
  if (cambio) guardar();
}

/* ---------- Semanas y objetivos ---------- */

function configSemana(lunes) {
  return estado.semanas[lunes] || estado.meta;
}

function infoSemana(lunes) {
  const dom = sumarDias(lunes, 6);
  const cfg = configSemana(lunes);
  return {
    lunes,
    dom,
    dias: rango(lunes, dom),
    ingreso: sumas(lunes, dom, 'ingreso'),
    gasto: sumas(lunes, dom, 'gasto'),
    metaIng: cfg.ingreso,
    limite: cfg.gasto,
    propia: !!estado.semanas[lunes]
  };
}

// Objetivo diario recalculado con lo que ya llevas registrado esta semana.
// Si hoy ya tiene movimiento de ese tipo, hoy deja de contar como día libre.
function objetivo(info, tipo) {
  const h = hoy();
  const idx = info.dias.indexOf(h);
  if (idx < 0) return null;
  const acum = sumas(info.lunes, h, tipo);
  const registradoHoy = sumas(h, h, tipo) > 0;
  const libres = (6 - idx) + (registradoHoy ? 0 : 1);
  const meta = tipo === 'ingreso' ? info.metaIng : info.limite;
  const restante = meta - acum;
  const diario = libres > 0 ? Math.max(0, restante) / libres : null;
  return { meta, acum, restante, libres, diario, pct: meta > 0 ? acum / meta : 0 };
}

// Texto de comparación con el periodo anterior
function textoComparativa(actual, previo, verbo, etiqueta, etiquetaPrev) {
  if (actual === 0 && previo === 0) return `${etiqueta} no hay movimientos, igual que ${etiquetaPrev}.`;
  if (previo === 0) return `${etiqueta} ${verbo} ${mx(actual)}, sin base de comparación en ${etiquetaPrev}.`;
  const cambio = ((actual - previo) / previo) * 100;
  if (Math.abs(cambio) < 0.5) return `${etiqueta} ${verbo} ${mx(actual)}, prácticamente lo mismo que ${etiquetaPrev}.`;
  const dir = cambio < 0 ? 'menos' : 'más';
  return `${etiqueta} ${verbo} ${mx(actual)}, un ${Math.abs(cambio).toFixed(0)}% ${dir} respecto a ${etiquetaPrev}.`;
}

// Color del calor: azul profundo → oro → naranja → rojo al tocar el límite
const PARADAS_CALOR = [[0, [23, 58, 94]], [0.5, [138, 106, 44]], [0.8, [224, 101, 74]], [1, [185, 28, 28]]];
function colorCalor(p) {
  const x = Math.max(0, Math.min(1, p));
  for (let i = 0; i < PARADAS_CALOR.length - 1; i++) {
    const [t0, c0] = PARADAS_CALOR[i];
    const [t1, c1] = PARADAS_CALOR[i + 1];
    if (x <= t1) {
      const t = (x - t0) / (t1 - t0);
      const c = c0.map((v, k) => Math.round(v + (c1[k] - v) * t));
      return `rgb(${c.join(',')})`;
    }
  }
  return 'rgb(185,28,28)';
}

/* ---------- Render general ---------- */

function renderTodo() {
  renderCabecera();
  renderVista();
  renderPanelDia();
}

function iniciales(nombre) {
  const partes = nombre.split(/\s+/).filter(Boolean);
  if (!partes.length) return '+';
  return partes.slice(0, 2).map(p => p[0].toUpperCase()).join('');
}

function renderCabecera() {
  const nombre = estado.nombre;
  $('hoy-texto').textContent = fechaLarga(hoy());
  $('perfil-nombre').textContent = nombre || 'Añade tu nombre';
  $('avatar').textContent = iniciales(nombre);
  $('bienvenida-titulo').textContent = nombre ? `Hola, ${nombre}` : 'Hola';
}

function abrirDialogoNombre() {
  const f = $('form-nombre');
  f.nombre.value = estado.nombre;
  $('dialogo-nombre').showModal();
  f.nombre.focus();
}

$('btn-perfil').addEventListener('click', abrirDialogoNombre);
$('nom-cancelar').addEventListener('click', () => $('dialogo-nombre').close());
$('form-nombre').addEventListener('submit', e => {
  e.preventDefault();
  estado.nombre = e.target.nombre.value.trim().slice(0, 40);
  guardar();
  $('dialogo-nombre').close();
  renderTodo();
});

function renderVista() {
  document.querySelectorAll('.tab').forEach(b => b.classList.toggle('activa', b.dataset.vista === vista));
  ['panel', 'calendario', 'semana', 'planes', 'resumen'].forEach(v => { $(`v-${v}`).hidden = v !== vista; });
  if (vista === 'panel') renderPanel();
  if (vista === 'calendario') renderCalendario();
  if (vista === 'semana') renderSemana();
  if (vista === 'planes') renderPlanes();
  if (vista === 'resumen') renderResumen();
}

/* ---------- Panel ---------- */

function renderPanel() {
  const h = hoy();
  const d = deltaDia(h);
  $('capital-num').textContent = mx(d.cur);

  const deltaEl = $('capital-delta');
  if (d.pct === null) {
    deltaEl.textContent = '';
    deltaEl.className = 'delta';
  } else {
    deltaEl.textContent = `${pct(d.pct, 2)}`;
    deltaEl.className = `delta ${d.diff >= 0 ? 'sube' : 'baja'}`;
  }
  const movHoy = sumas(h, h, 'ingreso') + sumas(h, h, 'gasto') > 0;
  $('capital-texto').textContent = !movHoy
    ? 'Sin movimientos hoy. El capital se mantiene igual que ayer.'
    : `Hoy ${d.diff >= 0 ? 'sumaste' : 'restaste'} ${mx(Math.abs(d.diff))} al capital${d.pct === null ? '' : ` (${pct(d.pct, 2)} respecto a ayer)`}.`;

  const mes = desdeIso(h);
  const { ini, fin } = periodoMes(mes.getFullYear(), mes.getMonth());
  const ant = mesAnterior(mes.getFullYear(), mes.getMonth());
  const pa = periodoMes(ant.anio, ant.mes);
  const ing = sumas(ini, fin, 'ingreso');
  const gas = sumas(ini, fin, 'gasto');
  const ingPrev = sumas(pa.ini, pa.fin, 'ingreso');
  const gasPrev = sumas(pa.ini, pa.fin, 'gasto');
  $('kpi-ing').textContent = mx(ing);
  $('kpi-gas').textContent = mx(gas);
  $('kpi-neto').textContent = mx(ing - gas);
  $('kpi-neto').className = (ing - gas) >= 0 ? 'verde' : 'rojo';
  $('kpi-ing-cmp').textContent = cmpTexto(ing, ingPrev);
  $('kpi-gas-cmp').textContent = cmpTexto(gas, gasPrev);
  $('kpi-neto-cmp').textContent = cmpTexto(ing - gas, ingPrev - gasPrev);

  renderGrafica();
  renderTarjetaObjetivo();
  renderRecientes();
}

function cmpTexto(actual, previo) {
  if (previo === 0) return ''; // sin base: no repetimos el aviso en cada cifra
  const c = ((actual - previo) / Math.abs(previo)) * 100;
  return `${pct(c)} vs mes anterior`;
}

function renderTarjetaObjetivo() {
  const info = infoSemana(lunesDe(hoy()));
  const oi = objetivo(info, 'ingreso');
  const og = objetivo(info, 'gasto');
  const bloqueIng = !oi ? '' : `
    <div>
      <p class="nota-chica">Ingresos · meta ${mx(oi.meta)}</p>
      <div class="objetivo-num">${oi.restante > 0
        ? `${mx(oi.diario)}<small>por día, ${oi.libres} ${oi.libres === 1 ? 'día' : 'días'} libres</small>`
        : `<span class="verde">Meta cumplida</span>`}</div>
      <div class="progreso"><span style="width:${Math.min(100, oi.pct * 100).toFixed(1)}%"></span></div>
      <p class="nota-chica">${mx(oi.acum)} de ${mx(oi.meta)} esta semana${oi.restante > 0 ? `, faltan ${mx(oi.restante)}` : ''}</p>
    </div>`;
  const bloqueGas = !og ? '' : `
    <div>
      <p class="nota-chica">Gastos · límite ${mx(og.meta)}</p>
      <div class="objetivo-num">${og.restante > 0
        ? `${mx(og.diario)}<small>disponible por día</small>`
        : `<span class="rojo">Límite superado</span>`}</div>
      <div class="progreso"><span class="${og.pct > 1 ? 'excedido' : ''}" style="width:${Math.min(100, og.pct * 100).toFixed(1)}%"></span></div>
      <p class="nota-chica">${mx(og.acum)} gastados de ${mx(og.meta)}</p>
    </div>`;
  $('tarjeta-objetivo').innerHTML = `
    <div class="cab-tarjeta"><h2 class="con-icono"><svg class="ico"><use href="#i-target"/></svg>Objetivo de hoy</h2><span class="nota-chica">Se recalcula cada día</span></div>
    ${bloqueIng || '<p class="vacio">Hoy no cae en la semana actual.</p>'}
    <div style="margin-top:18px">${bloqueGas}</div>`;
}

function renderRecientes() {
  const lista = [...estado.movimientos].sort((a, b) => (b.fecha + b.id).localeCompare(a.fecha + a.id)).slice(0, 6);
  $('tarjeta-recientes').innerHTML = `
    <div class="cab-tarjeta"><h2>Últimos movimientos</h2></div>
    ${lista.length
      ? `<ul class="lista-filas">${lista.map(m => `
          <li>
            <div><span>${escapar(m.categoria)}</span><span class="sub">${corto(m.fecha)}${m.nota ? ' · ' + escapar(m.nota) : ''}</span></div>
            <span class="monto ${m.tipo === 'ingreso' ? 'ing' : 'gas'}">${m.tipo === 'ingreso' ? '+' : '−'}${mx2(m.monto)}</span>
          </li>`).join('')}</ul>`
      : '<p class="vacio">Aún no hay movimientos. Usa “+ Movimiento” para empezar.</p>'}`;
}

function corto(f) {
  const d = desdeIso(f);
  return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`;
}

function renderGrafica() {
  if (typeof Chart === 'undefined') {
    $('aviso-grafica').hidden = false;
    return;
  }
  $('aviso-grafica').hidden = true;
  const dias = Number($('rango-grafica').value) || 90;
  const fin = hoy();
  const ini = sumarDias(fin, -(dias - 1));
  const etiquetas = [];
  const valores = [];
  let saldo = saldoAl(sumarDias(ini, -1));
  for (const f of rango(ini, fin)) {
    saldo += netoDia(f) + ajusteDia(f);
    etiquetas.push(dias > 90 ? MESES[desdeIso(f).getMonth()].slice(0, 3) : `${desdeIso(f).getDate()}/${desdeIso(f).getMonth() + 1}`);
    valores.push(Math.round(saldo * 100) / 100);
  }
  if (graficas.capital) graficas.capital.destroy();
  graficas.capital = new Chart($('grafica-capital'), {
    type: 'line',
    data: {
      labels: etiquetas,
      datasets: [{
        data: valores,
        borderColor: '#d4a34a',
        backgroundColor: (ctx) => {
          const { chart } = ctx;
          const { ctx: c, chartArea } = chart;
          if (!chartArea) return 'rgba(212,163,74,0.1)';
          const g = c.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
          g.addColorStop(0, 'rgba(212,163,74,0.35)');
          g.addColorStop(1, 'rgba(212,163,74,0)');
          return g;
        },
        fill: true,
        tension: 0.3,
        borderWidth: 2,
        pointRadius: 0,
        pointHoverRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0f1b30',
          borderColor: '#d4a34a',
          borderWidth: 1,
          titleFont: { family: 'IBM Plex Mono' },
          bodyFont: { family: 'IBM Plex Mono' },
          callbacks: { label: c => ` ${mx(c.parsed.y)}` }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#8ea3c2', maxTicksLimit: 8, font: { family: 'IBM Plex Mono', size: 11 } } },
        y: {
          grid: { color: 'rgba(160,190,230,0.08)' },
          ticks: { color: '#8ea3c2', font: { family: 'IBM Plex Mono', size: 11 }, callback: v => mx(v) }
        }
      }
    }
  });
}

/* ---------- Calendario ---------- */

function renderCalendario() {
  $('cal-titulo').textContent = `${MESES[calSel.mes]} ${calSel.anio}`;
  const { anio, mes } = calSel;
  const offset = (new Date(anio, mes, 1).getDay() + 6) % 7;
  const total = ultimoDia(anio, mes);
  const h = hoy();
  let html = '';
  for (let i = 0; i < offset; i++) html += '<span class="dia-cal vacio"></span>';
  for (let d = 1; d <= total; d++) {
    const f = `${anio}-${pad(mes + 1)}-${pad(d)}`;
    const neto = netoDia(f);
    const hayMov = estado.movimientos.some(m => m.fecha === f);
    const clase = !hayMov ? '' : neto >= 0 ? 'pos' : 'neg';
    const gas = sumas(f, f, 'gasto');
    html += `
      <button class="dia-cal ${clase}${f === h ? ' hoy' : ''}" data-fecha="${f}" aria-label="${fechaLarga(f)}">
        <span class="num">${d}</span>
        ${hayMov
          ? `<span class="neto ${neto >= 0 ? 'pos' : 'neg'}">${mxCorto(neto)}</span>`
          : '<span class="neto">·</span>'}
        <span class="ref">${gas > 0 ? '−' + mx(gas) + ' gasto' : ''}</span>
      </button>`;
  }
  $('cal-rejilla').innerHTML = html;

  // Resumen del mes mostrado
  const { ini, fin } = periodoMes(anio, mes);
  const ingMes = sumas(ini, fin, 'ingreso');
  const gasMes = sumas(ini, fin, 'gasto');
  $('cal-resumen').innerHTML = `
    <span class="chip ing">Ingresos <b>${mx(ingMes)}</b></span>
    <span class="chip gas">Gastos <b>${mx(gasMes)}</b></span>
    <span class="chip ${ingMes - gasMes >= 0 ? 'ing' : 'gas'}">Neto <b>${mx(ingMes - gasMes)}</b></span>`;
}

/* ---------- Semana ---------- */

function renderSemana() {
  const info = infoSemana(semanaSel);
  const d0 = desdeIso(info.lunes);
  $('sem-titulo').textContent = `${d0.getDate()} ${MESES[d0.getMonth()].slice(0, 3)} – ${desdeIso(info.dom).getDate()} ${MESES[desdeIso(info.dom).getMonth()].slice(0, 3)} ${desdeIso(info.dom).getFullYear()}`;

  // Resumen con comparativa textual
  const prev = infoSemana(sumarDias(info.lunes, -7));
  const txtIng = textoComparativa(info.ingreso, prev.ingreso, 'ganaste', 'Esta semana', 'la semana anterior');
  const txtGas = textoComparativa(info.gasto, prev.gasto, 'gastaste', 'esta semana', 'la semana anterior');
  const neto = info.ingreso - info.gasto;
  $('sem-resumen').innerHTML = `
    <div class="cab-tarjeta"><h2>Resumen semanal</h2></div>
    <div class="comparativa">
      <div class="bloque"><h3>Ingresos</h3><div class="cifra verde">${mx(info.ingreso)}</div><p>${escapar(txtIng)}</p></div>
      <div class="bloque"><h3>Gastos</h3><div class="cifra rojo">${mx(info.gasto)}</div><p>${escapar(txtGas)}</p></div>
    </div>
    <p class="resumen-linea" style="margin-top:14px">Neto de la semana: <b class="${neto >= 0 ? 'verde' : 'rojo'}">${mx(neto)}</b></p>`;

  // Objetivos y configuración de la semana
  const oi = objetivo(info, 'ingreso');
  const og = objetivo(info, 'gasto');
  const enCurso = !!(oi && og);
  $('sem-objetivos').innerHTML = `
    <div class="cab-tarjeta"><h2>Límites de la semana</h2>${info.propia ? '<span class="nota-chica">Personalizada</span>' : '<span class="nota-chica">Valores generales</span>'}</div>
    ${enCurso
      ? `<p class="resumen-linea">Ingreso objetivo diario: <b class="verde">${oi.restante > 0 ? mx(oi.diario) : 'meta cumplida'}</b></p>
         <p class="resumen-linea">Gasto disponible diario: <b>${og.restante > 0 ? mx(og.diario) : 'límite superado'}</b></p>`
      : '<p class="nota-chica">Esta semana no incluye hoy; los objetivos diarios se muestran en la semana actual.</p>'}
    <form id="form-semana" class="fila" style="margin-top:14px">
      <label>Límite de gasto
        <input name="gasto" type="number" min="0" step="50" value="${info.limite}">
      </label>
      <label>Meta de ingreso
        <input name="ingreso" type="number" min="0" step="50" value="${info.metaIng}">
      </label>
      <div class="acciones" style="grid-column:1/-1;margin-top:0">
        ${info.propia ? '<button type="button" class="enlace" id="sem-restablecer">Usar valores generales</button>' : ''}
        <span class="espacio"></span>
        <button type="submit" class="btn-primario">Guardar semana</button>
      </div>
    </form>`;

  // Calor: el color sube según el porcentaje del límite acumulado al cierre de cada día
  const h = hoy();
  $('sem-calor').innerHTML = info.dias.map((f, i) => {
    const futuro = f > h;
    const acum = sumas(info.lunes, f, 'gasto');
    const diaGasto = sumas(f, f, 'gasto');
    const p = info.limite > 0 ? acum / info.limite : 0;
    const fondo = futuro ? 'rgba(255,255,255,0.03)' : colorCalor(p);
    return `
      <div class="celda-calor ${futuro ? 'futuro' : ''}" style="background:${fondo}" title="${fechaLarga(f)}">
        <span class="d">${DIAS_CORTOS[i]} ${desdeIso(f).getDate()}</span>
        <span class="n">${futuro ? 'pendiente' : `−${mx(diaGasto)}`}</span>
        <span class="p">${futuro ? '—' : `${(p * 100).toFixed(0)}%`}</span>
      </div>`;
  }).join('');
}

/* ---------- Resumen ---------- */

function periodoResumen() {
  if (resSel.tipo === 'semana') {
    const info = infoSemana(resSel.lunes);
    const prevLunes = sumarDias(resSel.lunes, -7);
    return {
      ini: resSel.lunes,
      fin: info.dom,
      prevIni: prevLunes,
      prevFin: sumarDias(resSel.lunes, -1),
      titulo: `Semana del ${corto(resSel.lunes)} al ${corto(info.dom)}`,
      etiqueta: 'Esta semana',
      etiquetaPrev: 'la semana anterior'
    };
  }
  const p = periodoMes(resSel.anio, resSel.mes);
  const a = mesAnterior(resSel.anio, resSel.mes);
  const pp = periodoMes(a.anio, a.mes);
  return {
    ini: p.ini, fin: p.fin, prevIni: pp.ini, prevFin: pp.fin,
    titulo: `${MESES[resSel.mes]} ${resSel.anio}`,
    etiqueta: 'Este mes',
    etiquetaPrev: 'el mes anterior'
  };
}

function renderResumen() {
  document.querySelectorAll('[data-periodo]').forEach(b => b.classList.toggle('activo', b.dataset.periodo === resSel.tipo));
  const p = periodoResumen();
  $('res-titulo').textContent = p.titulo;

  const ing = sumas(p.ini, p.fin, 'ingreso');
  const gas = sumas(p.ini, p.fin, 'gasto');
  const ingPrev = sumas(p.prevIni, p.prevFin, 'ingreso');
  const gasPrev = sumas(p.prevIni, p.prevFin, 'gasto');
  const netoAct = ing - gas;
  const netoPrev = ingPrev - gasPrev;

  const verbo = resSel.tipo === 'semana' ? 'ganaste' : 'ganaste';
  $('res-comparativa').innerHTML = `
    <div class="bloque">
      <h3>Ingresos</h3>
      <div class="cifra verde">${mx(ing)}</div>
      <p>${escapar(textoComparativa(ing, ingPrev, verbo, p.etiqueta, p.etiquetaPrev))}</p>
    </div>
    <div class="bloque">
      <h3>Gastos</h3>
      <div class="cifra rojo">${mx(gas)}</div>
      <p>${escapar(textoComparativa(gas, gasPrev, 'gastaste', p.etiqueta, p.etiquetaPrev))}</p>
    </div>
    <div class="bloque">
      <h3>Neto</h3>
      <div class="cifra ${netoAct >= 0 ? 'verde' : 'rojo'}">${mx(netoAct)}</div>
      <p>${escapar(netoPrev === 0 && netoAct === 0
        ? `${p.etiqueta} no hubo neto y ${p.etiquetaPrev} tampoco.`
        : `${p.etiqueta} ${netoAct >= 0 ? 'quedó' : 'quedó en negativo'} con ${mx(Math.abs(netoAct))}, ${netoPrev === 0 ? `sin base en ${p.etiquetaPrev}` : `${netoAct - netoPrev >= 0 ? 'mejor' : 'peor'} que ${p.etiquetaPrev} por ${mx(Math.abs(netoAct - netoPrev))}`}.`)}</p>
    </div>`;

  pintarPastel('pastel-gastos', 'lista-gastos', porCategoria(p.ini, p.fin, 'gasto'), gas);
  pintarPastel('pastel-ingresos', 'lista-ingresos', porCategoria(p.ini, p.fin, 'ingreso'), ing);
}

function pintarPastel(canvasId, listaId, datos, total) {
  const entradas = Object.entries(datos).sort((a, b) => b[1] - a[1]);
  const colores = entradas.map((_, i) => PALETA[i % PALETA.length]);
  $(listaId).innerHTML = entradas.length
    ? entradas.map(([cat, monto], i) => `
        <li>
          <span class="c"><i class="punto" style="background:${colores[i]}"></i>${escapar(cat)}</span>
          <span class="monto">${mx(monto)} · ${total ? ((monto / total) * 100).toFixed(0) : 0}%</span>
        </li>`).join('')
    : '<li class="vacio">Sin movimientos en este periodo.</li>';

  if (typeof Chart === 'undefined') return;
  if (graficas[canvasId]) graficas[canvasId].destroy();
  if (!entradas.length) {
    graficas[canvasId] = null;
    return;
  }
  graficas[canvasId] = new Chart($(canvasId), {
    type: 'doughnut',
    data: {
      labels: entradas.map(e => e[0]),
      datasets: [{ data: entradas.map(e => Math.round(e[1] * 100) / 100), backgroundColor: colores, borderColor: '#0f1b30', borderWidth: 2 }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => ` ${c.label}: ${mx(c.parsed)}` } }
      }
    }
  });
}

/* ---------- Panel del día ---------- */

function abrirDia(f) {
  fechaAbierta = f;
  renderPanelDia();
  $('panel-dia').classList.add('abierto');
  $('panel-dia').setAttribute('aria-hidden', 'false');
}

function cerrarPanelDia() {
  fechaAbierta = null;
  $('panel-dia').classList.remove('abierto');
  $('panel-dia').setAttribute('aria-hidden', 'true');
  $('contenido-dia').innerHTML = '';
}

function renderPanelDia() {
  if (!fechaAbierta) return;
  const f = fechaAbierta;
  const ing = sumas(f, f, 'ingreso');
  const gas = sumas(f, f, 'gasto');
  const d = deltaDia(f);
  const movs = estado.movimientos
    .filter(m => m.fecha === f)
    .sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === 'ingreso' ? -1 : 1));

  $('contenido-dia').innerHTML = `
    <p class="fecha">${escapar(fechaLarga(f))}</p>
    <h2>Día de caja</h2>
    <div class="resumen-dia" style="margin-top:14px">
      <div><span>Ingresos</span><strong class="verde">${mx(ing)}</strong></div>
      <div><span>Gastos</span><strong class="rojo">${mx(gas)}</strong></div>
      <div><span>Neto</span><strong class="${ing - gas >= 0 ? 'verde' : 'rojo'}">${mx(ing - gas)}</strong></div>
    </div>
    <p class="nota-chica">Capital al cierre: <b>${mx(d.cur)}</b>${d.pct === null ? '' : ` · <span class="${d.diff >= 0 ? 'verde' : 'rojo'}">${pct(d.pct, 2)}</span>`}</p>
    <button class="btn-primario" id="dia-agregar" style="margin-top:14px;width:100%">+ Agregar movimiento a este día</button>
    <h3>Movimientos</h3>
    ${movs.length
      ? movs.map(m => `
          <div class="mov-fila">
            <div>
              <span>${escapar(m.categoria)}</span>${m.recKey ? ' <span class="nota-chica">· repetido</span>' : ''}
              <small>${escapar(m.nota || (m.tipo === 'ingreso' ? 'Ingreso' : 'Gasto'))}</small>
            </div>
            <div style="display:flex;align-items:center;gap:10px">
              <span class="monto ${m.tipo === 'ingreso' ? 'ing' : 'gas'}">${m.tipo === 'ingreso' ? '+' : '−'}${mx2(m.monto)}</span>
              <button class="borrar" data-borrar="${m.id}" aria-label="Borrar movimiento">×</button>
            </div>
          </div>`).join('')
      : '<p class="vacio">Sin movimientos en este día.</p>'}
    ${estado.ajustes.some(a => a.fecha === f) ? `
      <h3>Ajustes de capital</h3>
      ${estado.ajustes.filter(a => a.fecha === f).map(a => `
        <div class="mov-fila">
          <div>
            <span>Capital editado</span>
            <small>No cuenta como ingreso ni gasto</small>
          </div>
          <div style="display:flex;align-items:center;gap:10px">
            <span class="monto">${a.monto >= 0 ? '+' : '−'}${mx2(Math.abs(a.monto))}</span>
            <button class="borrar" data-borrar-ajuste="${a.id}" aria-label="Borrar ajuste">×</button>
          </div>
        </div>`).join('')}` : ''}`;
}

/* ---------- Movimientos ---------- */

function categoriasPara(tipo) {
  return tipo === 'ingreso' ? CAT_INGRESO : estado.catGasto;
}

function llenarCategorias(tipo, seleccion) {
  const sel = $('form-mov').categoria;
  sel.innerHTML = categoriasPara(tipo).map(c => `<option value="${escapar(c)}" ${c === seleccion ? 'selected' : ''}>${escapar(c)}</option>`).join('');
}

function abrirDialogoMov(fecha = null) {
  const form = $('form-mov');
  form.reset();
  const tipo = 'ingreso';
  form.querySelector('input[name="tipo"][value="ingreso"]').checked = true;
  form.fecha.value = fecha || hoy();
  llenarCategorias(tipo);
  $('dialogo-mov').showModal();
}

$('form-mov').querySelectorAll('input[name="tipo"]').forEach(r => {
  r.addEventListener('change', () => llenarCategorias(r.value));
});

$('form-mov').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  const monto = Math.round(Number(f.monto.value) * 100) / 100;
  const fecha = f.fecha.value;
  if (!(monto > 0) || !esFecha(fecha)) return;
  const tipo = f.tipo.value === 'gasto' ? 'gasto' : 'ingreso';
  const datos = {
    tipo,
    monto,
    categoria: f.categoria.value || 'Otros',
    nota: f.nota.value.trim().slice(0, 80)
  };

  if (f.repetir.checked) {
    const regla = { id: idNuevo(), ...datos, dia: desdeIso(fecha).getDate(), desde: fecha, omitidos: [] };
    estado.recurrentes.push(regla);
  }
  estado.movimientos.push({ id: idNuevo(), fecha, ...datos, recKey: null });
  materializarRecurrentes();
  guardar();
  $('dialogo-mov').close();
  renderTodo();
});

$('mov-cancelar').addEventListener('click', () => $('dialogo-mov').close());

function borrarMovimiento(id) {
  const m = estado.movimientos.find(x => x.id === id);
  if (!m) return;
  const copia = JSON.stringify(estado);
  if (m.recKey) {
    const regla = estado.recurrentes.find(r => r.id === m.recKey.split('|')[0]);
    if (regla) {
      regla.omitidos = regla.omitidos || [];
      regla.omitidos.push(m.fecha);
    }
  }
  estado.movimientos = estado.movimientos.filter(x => x.id !== id);
  guardar();
  renderTodo();
  mostrarToast('Movimiento borrado', { texto: 'Deshacer', fn: () => restaurar(copia) });
}

/* ---------- Editar capital total ---------- */

function abrirDialogoCapital() {
  const f = $('form-capital');
  const hoyIso = hoy();
  f.total.value = Math.round(saldoAl(hoyIso) * 100) / 100;
  f.fecha.value = hoyIso;
  $('dialogo-capital').showModal();
}

$('btn-capital').addEventListener('click', abrirDialogoCapital);
$('cap-cancelar').addEventListener('click', () => $('dialogo-capital').close());

$('form-capital').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  const objetivo = Math.round(Number(f.total.value) * 100) / 100;
  const fecha = f.fecha.value;
  if (!Number.isFinite(objetivo) || !esFecha(fecha)) return;
  // El ajuste lleva el capital de esa fecha exactamente al valor indicado
  const ajuste = Math.round((objetivo - saldoAl(fecha)) * 100) / 100;
  const copia = JSON.stringify(estado);
  if (ajuste !== 0) {
    estado.ajustes.push({ id: idNuevo(), fecha, monto: ajuste });
    guardar();
  }
  $('dialogo-capital').close();
  renderTodo();
  mostrarToast(ajuste === 0 ? 'Ese ya era tu capital' : 'Capital actualizado', { texto: 'Deshacer', fn: () => restaurar(copia) });
});

function borrarAjuste(id) {
  const copia = JSON.stringify(estado);
  estado.ajustes = estado.ajustes.filter(a => a.id !== id);
  guardar();
  renderTodo();
  mostrarToast('Ajuste borrado', { texto: 'Deshacer', fn: () => restaurar(copia) });
}

/* ---------- Planes: gastos futuros (no tocan el capital real) ---------- */

function renderPlanes() {
  const h = hoy();
  const base = saldoAl(h);
  const reserva = estado.reserva || 0;
  const lista = [...estado.planeados].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));

  const form = $('form-plan');
  if (!form.elements.categoria.options.length) {
    form.elements.categoria.innerHTML = estado.catGasto.map(c => `<option value="${escapar(c)}">${escapar(c)}</option>`).join('');
  }
  if (document.activeElement !== form.elements.reserva) {
    form.elements.reserva.value = estado.reserva || '';
  }

  let saldo = base;
  const puntos = [{ etiqueta: 'Hoy', valor: base }];
  const filas = lista.map(p => {
    saldo -= p.monto;
    puntos.push({ etiqueta: corto(p.fecha), valor: saldo });
    return { ...p, despues: saldo };
  });

  $('plan-hoy').textContent = mx(base);
  $('plan-final').textContent = mx(saldo);
  $('plan-final').className = `plan-num ${saldo < reserva ? 'rojo' : 'verde'}`;
  $('plan-aviso-final').textContent = !lista.length
    ? 'Agrega gastos planeados para ver cómo quedaría tu capital.'
    : saldo < 0
      ? 'Con estos gastos quedarías en negativo.'
      : saldo < reserva
        ? 'Quedarías por debajo de la reserva que quieres conservar.'
        : 'Te quedarías por encima de tu reserva.';

  $('plan-lista').innerHTML = filas.length ? filas.map(p => `
    <li class="plan-fila ${p.fecha < h ? 'vencido' : ''} ${p.despues < reserva ? 'alerta' : ''}">
      <div>
        <span class="plan-nombre">${escapar(p.nombre)}</span>
        <small>${corto(p.fecha)}${p.fecha < h ? ' · vencido' : ''} · ${escapar(p.categoria)}</small>
      </div>
      <div class="plan-cifras">
        <span class="monto gas">−${mx2(p.monto)}</span>
        <small>queda ${mx(p.despues)}</small>
      </div>
      <div class="plan-acciones">
        <button class="btn-ghost" data-pagar="${p.id}">Ya lo pagué</button>
        <button class="borrar" data-borrar-plan="${p.id}" aria-label="Borrar gasto planeado">×</button>
      </div>
    </li>`).join('') : '<p class="vacio">No tienes gastos planeados.</p>';

  if (typeof Chart === 'undefined') return;
  if (graficas.plan) graficas.plan.destroy();
  graficas.plan = new Chart($('plan-grafica'), {
    type: 'line',
    data: {
      labels: puntos.map(x => x.etiqueta),
      datasets: [{
        data: puntos.map(x => Math.round(x.valor * 100) / 100),
        borderColor: '#d7ff3f',
        backgroundColor: 'rgba(215, 255, 63, 0.12)',
        fill: true,
        stepped: true,
        borderWidth: 2,
        pointRadius: 4,
        pointBackgroundColor: '#d7ff3f'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: c => ` ${mx(c.parsed.y)}` } }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#8e8ea3' } },
        y: { grid: { color: 'rgba(170, 170, 190, 0.08)' }, ticks: { color: '#8e8ea3', callback: v => mx(v) } }
      }
    }
  });
}

$('form-plan').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  const nombre = f.nombre.value.trim();
  const monto = Math.round(Number(f.monto.value) * 100) / 100;
  const fecha = f.fecha.value;
  if (!nombre || !(monto > 0) || !esFecha(fecha)) return;
  estado.planeados.push({
    id: idNuevo(),
    nombre: nombre.slice(0, 60),
    monto,
    fecha,
    categoria: f.categoria.value || 'Otros'
  });
  guardar();
  f.nombre.value = '';
  f.monto.value = '';
  f.fecha.value = '';
  renderTodo();
});

$('form-plan').elements.reserva.addEventListener('change', e => {
  estado.reserva = Math.max(0, numDef(e.target.value, 0));
  guardar();
  renderTodo();
});

$('plan-lista').addEventListener('click', e => {
  const pagar = e.target.closest('button[data-pagar]');
  const borrar = e.target.closest('button[data-borrar-plan]');
  if (!pagar && !borrar) return;
  const copia = JSON.stringify(estado);

  if (pagar) {
    const p = estado.planeados.find(x => x.id === pagar.dataset.pagar);
    if (!p) return;
    // Se registra como gasto real; si la fecha prevista ya pasó, queda en esa fecha; si es futura, hoy
    const h = hoy();
    estado.movimientos.push({
      id: idNuevo(),
      fecha: p.fecha > h ? h : p.fecha,
      tipo: 'gasto',
      monto: p.monto,
      categoria: p.categoria || 'Otros',
      nota: p.nombre,
      recKey: null
    });
    estado.planeados = estado.planeados.filter(x => x.id !== p.id);
    guardar();
    renderTodo();
    mostrarToast('Registrado como gasto real', { texto: 'Deshacer', fn: () => restaurar(copia) });
    return;
  }

  estado.planeados = estado.planeados.filter(x => x.id !== borrar.dataset.borrarPlan);
  guardar();
  renderTodo();
  mostrarToast('Gasto planeado borrado', { texto: 'Deshacer', fn: () => restaurar(copia) });
});

/* ---------- Ajustes ---------- */

function abrirAjustes() {
  const f = $('form-ajustes');
  f.capital.value = estado.capitalInicial || '';
  f.gasto.value = estado.meta.gasto;
  f.ingreso.value = estado.meta.ingreso;
  f.catGasto.value = estado.catGasto.join(', ');
  $('dialogo-ajustes').showModal();
}

$('form-ajustes').addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  estado.capitalInicial = numDef(f.capital.value, 0);
  estado.meta.gasto = Math.max(0, numDef(f.gasto.value, 3000));
  estado.meta.ingreso = Math.max(0, numDef(f.ingreso.value, 3000));
  const cats = [...new Set(f.catGasto.value.split(',').map(c => c.trim()).filter(Boolean))].slice(0, 12);
  estado.catGasto = cats.length ? cats : CAT_GASTO_DEF.slice();
  guardar();
  $('dialogo-ajustes').close();
  renderTodo();
});

$('aj-cancelar').addEventListener('click', () => $('dialogo-ajustes').close());

/* ---------- Respaldos ---------- */

function descargar(nombre, contenido, tipo) {
  const blob = new Blob([contenido], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(url);
}

$('aj-exportar').addEventListener('click', () => {
  descargar(`libro-caja-${hoy()}.json`, JSON.stringify(estado, null, 2), 'application/json');
});

$('aj-exportar-csv').addEventListener('click', () => {
  const celda = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const filas = [['fecha', 'tipo', 'monto', 'categoria', 'nota'].join(',')];
  [...estado.movimientos].sort((a, b) => a.fecha.localeCompare(b.fecha)).forEach(m => {
    filas.push([m.fecha, m.tipo, m.monto.toFixed(2), celda(m.categoria), celda(m.nota)].join(','));
  });
  descargar(`libro-caja-${hoy()}.csv`, '\ufeff' + filas.join('\n'), 'text/csv;charset=utf-8');
});

$('input-importar').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let datos;
  try {
    datos = JSON.parse(await file.text());
    if (!datos || !Array.isArray(datos.movimientos)) throw new Error('formato');
  } catch (err) {
    alert('Ese archivo no parece un respaldo de Cofre.');
    return;
  }
  if (!confirm('Esto reemplazará los datos actuales de este navegador. ¿Continuar?')) return;
  const copia = JSON.stringify(estado);
  estado = normalizar(datos);
  guardar();
  renderTodo();
  mostrarToast('Respaldo importado', { texto: 'Deshacer', fn: () => restaurar(copia) });
});

/* ---------- Toast y deshacer ---------- */

function mostrarToast(texto, accion = null) {
  $('toast-texto').textContent = texto;
  const b = $('toast-accion');
  if (accion) {
    b.hidden = false;
    b.textContent = accion.texto;
    b.onclick = () => { accion.fn(); ocultarToast(); };
  } else {
    b.hidden = true;
    b.onclick = null;
  }
  $('toast').hidden = false;
  clearTimeout(timerToast);
  timerToast = setTimeout(ocultarToast, 6500);
}

function ocultarToast() {
  $('toast').hidden = true;
  clearTimeout(timerToast);
}

function restaurar(copia) {
  estado = normalizar(JSON.parse(copia));
  guardar();
  renderTodo();
}

/* ---------- Eventos ---------- */

document.querySelectorAll('.tab').forEach(b => {
  b.addEventListener('click', () => { vista = b.dataset.vista; renderVista(); });
});

$('btn-nuevo').addEventListener('click', () => abrirDialogoMov(fechaAbierta));
$('btn-ajustes').addEventListener('click', abrirAjustes);
$('rango-grafica').addEventListener('change', renderGrafica);

// Calendario
$('cal-ant').addEventListener('click', () => {
  calSel = calSel.mes === 0 ? { anio: calSel.anio - 1, mes: 11 } : { anio: calSel.anio, mes: calSel.mes - 1 };
  renderCalendario();
});
$('cal-sig').addEventListener('click', () => {
  calSel = calSel.mes === 11 ? { anio: calSel.anio + 1, mes: 0 } : { anio: calSel.anio, mes: calSel.mes + 1 };
  renderCalendario();
});
$('cal-hoy').addEventListener('click', () => {
  const d = new Date();
  calSel = { anio: d.getFullYear(), mes: d.getMonth() };
  renderCalendario();
});
$('cal-rejilla').addEventListener('click', e => {
  const c = e.target.closest('.dia-cal[data-fecha]');
  if (c) abrirDia(c.dataset.fecha);
});

// Semana
$('sem-ant').addEventListener('click', () => { semanaSel = sumarDias(semanaSel, -7); renderSemana(); });
$('sem-sig').addEventListener('click', () => { semanaSel = sumarDias(semanaSel, 7); renderSemana(); });
$('sem-hoy').addEventListener('click', () => { semanaSel = lunesDe(hoy()); renderSemana(); });

$('sem-objetivos').addEventListener('submit', e => {
  if (!e.target.matches('#form-semana')) return;
  e.preventDefault();
  const f = e.target;
  estado.semanas[semanaSel] = {
    gasto: Math.max(0, numDef(f.gasto.value, 0)),
    ingreso: Math.max(0, numDef(f.ingreso.value, 0))
  };
  guardar();
  renderTodo();
});

$('sem-objetivos').addEventListener('click', e => {
  if (!e.target.closest('#sem-restablecer')) return;
  delete estado.semanas[semanaSel];
  guardar();
  renderTodo();
});

// Resumen
document.querySelectorAll('[data-periodo]').forEach(b => {
  b.addEventListener('click', () => {
    resSel = { ...resSel, tipo: b.dataset.periodo };
    renderResumen();
  });
});
function moverResumen(dir) {
  if (resSel.tipo === 'semana') {
    resSel = { ...resSel, lunes: sumarDias(resSel.lunes, 7 * dir) };
  } else {
    let mes = resSel.mes + dir;
    let anio = resSel.anio;
    if (mes < 0) { mes = 11; anio--; }
    if (mes > 11) { mes = 0; anio++; }
    resSel = { ...resSel, mes, anio };
  }
  renderResumen();
}
$('res-ant').addEventListener('click', () => moverResumen(-1));
$('res-sig').addEventListener('click', () => moverResumen(1));

// Panel del día
$('cerrar-dia').addEventListener('click', cerrarPanelDia);
$('contenido-dia').addEventListener('click', e => {
  if (e.target.closest('#dia-agregar')) { abrirDialogoMov(fechaAbierta); return; }
  const ba = e.target.closest('button[data-borrar-ajuste]');
  if (ba) { borrarAjuste(ba.dataset.borrarAjuste); return; }
  const b = e.target.closest('button[data-borrar]');
  if (b) borrarMovimiento(b.dataset.borrar);
});

document.addEventListener('keydown', e => {
  if (e.target.matches('input, textarea, select')) return;
  if (e.key === 'Escape') cerrarPanelDia();
});

// Arranque
materializarRecurrentes();
renderTodo();
