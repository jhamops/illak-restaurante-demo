import * as L from './logica.js';
import { crearAlmacen } from './almacen.js';

const $ = s => document.querySelector(s);
const vista = $('#vista'), capa = $('#capa'), dlg = $('#dialogo');
const EN_CLAUDE = !!window.claude?.use; // ahí no se puede imprimir
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hora = t => new Date(t).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' });
const minutos = t => Math.max(0, Math.round((Date.now() - t) / 60000));
const hace = t => { const m = minutos(t); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const si = (c, x) => c ? x : '';
const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// ---------- los perfiles: cada uno abre SOLO lo suyo ----------
const PERFILES = {
  tablet: { nombre: 'Tablet de pedidos', quien: 'La comparten los mozos', hace: ['Toma el pedido y lo manda', 'Pide la cuenta de la mesa'], no: 'No cobra ni ve la plata del día', menu: [] },
  caja: { nombre: 'Caja', quien: 'Quien cobra', hace: ['Aquí salen las comandas y las precuentas', 'Cobra, da boleta y libera la mesa'], no: 'No ve el resumen del dueño', menu: [['caja', 'Cobrar'], ['caja-papeles', 'Papeles'], ['caja-carta', 'Carta de hoy']] },
  dueno: { nombre: 'Dueño', quien: 'Quien manda', hace: ['Ve lo vendido y lo que se quitó', 'Cambia la carta, los precios y las mesas'], no: '', menu: [['dueno', 'El día'], ['dueno-carta', 'La carta'], ['dueno-salon', 'Las mesas']] },
  cocina: { nombre: 'Cocina', quien: 'Opcional: solo si hay pantalla', hace: ['Ve qué preparar y cuánto espera', 'Avisa al mozo cuando está listo'], no: 'Sin pantalla, la cocina trabaja con el papel', menu: [] },
  cliente: { nombre: 'Celular del cliente', quien: 'Escanea el código QR de su mesa', hace: ['Ve la carta y pide', 'Llama al mozo o pide la cuenta'], no: 'Nada va a cocina sin que el mozo confirme', menu: [] },
};

// ---------- lo que la pantalla recuerda mientras está abierta (no es del negocio) ----------
const UI = { grupo: L.GRUPOS[0], f: {}, dlg: null, cobro: {}, carrito: [], papelesVistos: null };
const ruta = () => (location.hash || '#inicio').slice(1);
const ir = r => { if (ruta() === r) pintar(); else location.hash = r; };
const perfilDe = r => { const p = r.split('-')[0]; return Object.hasOwn(PERFILES, p) ? p : null; };
const idDe = r => r.slice(r.indexOf('-') + 1);

const A = crearAlmacen(deAfuera => { if (deAfuera || UI.lista) alLlegar(); });
const mesaPorId = id => A.E.mesas.find(m => m.id === id);

// ---------- avisos ----------
let tAviso;
function avisar(texto, { error = false, paso = null } = {}) {
  const a = $('#aviso');
  a.className = 'aviso' + si(error, ' error');
  a.innerHTML = `<span>${esc(texto)}</span>${si(paso, '<button type="button">DESHACER</button>')}`;
  a.hidden = false;
  if (paso) a.querySelector('button').onclick = () => { A.deshacer(paso); a.hidden = true; pintar(); };
  clearTimeout(tAviso);
  tAviso = setTimeout(() => { a.hidden = true; }, paso ? 8000 : 4500);
}
// Hace un paso y repinta. Devuelve { res, id } o null si la regla no lo dejó.
function hacer(tipo, ...args) {
  let r = null;
  try { r = A.hacer(tipo, ...args); } catch (err) { avisar(err.message, { error: true }); }
  imprimirNuevos(); pintar();
  return r;
}
function hacerYAvisar(texto, tipo, ...args) { const r = hacer(tipo, ...args); if (r) avisar(texto, { paso: r.id }); return r; }

// ---------- piezas ----------
const est = (clase, txt) => `<span class="est ${clase}">${txt}</span>`;
const ESTADO = { libre: 'Libre', comiendo: 'Comiendo', cuenta: 'Pidió la cuenta' };
const elec = it => it.eleccion?.length ? it.eleccion.map(esc).join(' + ') : '';
const btn = (acc, txt, datos = {}, clase = '', mas = '') => `<button type="button" class="${clase}" data-acc="${acc}" ${Object.entries(datos).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')} ${mas}>${txt}</button>`;
const campo = (id, etiqueta, mas = '', inicial = '') => `<label class="campo"><span>${etiqueta}</span><input id="${id}" data-f autocomplete="off" value="${esc(UI.f[id] ?? inicial)}" ${mas}></label>`;
const opciones = (acc, lista, elegido, clase = '') => `<div class="opciones ${clase}">${lista.map(([v, t]) => btn(acc, esc(t), { v }, '', `aria-pressed="${v === elegido}"`)).join('')}</div>`;

function sillas(n, redonda) {
  if (redonda) return Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI - Math.PI / 2;
    return `<i class="silla" style="left:calc(50% + ${(Math.cos(a) * 52).toFixed(1)}px - 10px);top:calc(50% + ${(Math.sin(a) * 52).toFixed(1)}px - 5px);transform:rotate(${(a + Math.PI / 2).toFixed(2)}rad)"></i>`; }).join('');
  const fila = (k, lado) => Array.from({ length: k }, (_, i) => `<i class="silla" style="left:calc(${((i + 1) / (k + 1)) * 100}% - 10px);${lado}:-14px"></i>`).join('');
  return fila(Math.ceil(n / 2), 'top') + fila(Math.floor(n / 2), 'bottom');
}
const formaDe = m => m.sillas <= 2 ? '' : m.sillas >= 6 ? 'larga' : (Number(m.nombre) % 3 === 0 ? 'redonda' : '');

// ---------- papeles (lo que sale por la ticketera) ----------
const renglones = items => items.map(it => `<p class="it">${it.cant} ${esc(it.nombre.toUpperCase())}</p>${(it.eleccion || []).map(x => `<p class="el">- ${esc(x)}</p>`).join('')}${si(it.nota, `<p class="ob">** ${esc((it.nota || '').toUpperCase())} **</p>`)}`).join('');
const filaPlata = (a, b, c = '') => `<div class="fila ${c}"><span>${a}</span><span>${b}</span></div>`;
function papelHTML(p) {
  if (p.tipo === 'precuenta') {
    const c = p.cuenta || {};
    return `<h3>LA SAZÓN</h3><hr><p class="cen"><b>PRECUENTA · ${esc(p.titulo.toUpperCase())}</b></p><p class="cen">${hora(p.hora)}${si(p.personas, ` · ${cuantos(p.personas, 'persona', 'personas')}`)}</p><hr>
      ${p.items.map(it => filaPlata(`${it.cant} ${esc(it.nombre)}`, (L.subtotal(it) / 100).toFixed(2))).join('')}
      <hr>${si(p.pagado, filaPlata('YA PAGADO', L.soles(p.pagado)))}${filaPlata('TOTAL', L.soles(p.total), 'tot')}
      ${si(c.entre > 1, `<p class="cen">Entre ${c.entre}: ${L.soles(L.partes(p.total, c.entre)[0])} cada uno</p>`)}<hr>
      <p class="cen">Puede pagar con EFECTIVO, YAPE o TARJETA</p>
      <p class="cen">${c.documento ? `${c.comprobante === 'factura' ? 'Factura' : 'Boleta'} a ${esc(c.documento)}` : '¿Boleta o factura? Díganos su DNI o RUC'}</p><p class="cen">No es comprobante de pago</p>`;
  }
  return `<h3>${p.tipo === 'anulacion' ? 'ANULADO: NO PREPARAR' : 'COMANDA'}</h3><p class="cen"><b class="mesa-t">${esc(p.titulo.toUpperCase())}</b></p>
    <p class="cen">${hora(p.hora)}${si(p.numero, ` · N.º ${p.numero}`)}</p><hr>${renglones(p.items)}<hr>${si(p.motivo, `<p class="cen">${esc(p.motivo)}</p>`)}`;
}
function comprobanteHTML(v) {
  const c = v.comprobante;
  return `<h3>LA SAZÓN</h3><p class="cen">Restaurante de ejemplo</p><hr>
    <p class="cen"><b>${c === 'nota' ? 'NOTA DE VENTA' : c === 'factura' ? 'FACTURA ELECTRÓNICA' : 'BOLETA DE VENTA ELECTRÓNICA'}</b></p>
    <p class="cen">${esc(v.numero)}</p><p class="cen">${new Date(v.hora).toLocaleDateString('es-PE')} ${hora(v.hora)} · ${esc(v.mesa)}</p>${si(v.cliente, `<p class="cen">Cliente: ${esc(v.cliente)}</p>`)}<hr>
    ${v.items.map(it => filaPlata(`${it.cant} ${esc(it.nombre)}`, (L.subtotal(it) / 100).toFixed(2))).join('')}<hr>${filaPlata('TOTAL', L.soles(v.total), 'tot')}
    ${v.pagos.map(p => filaPlata(p.medio, L.soles(p.monto)) + si(p.recibe != null && p.recibe > p.monto, filaPlata('VUELTO', L.soles(p.recibe - p.monto)))).join('')}
    <hr><p class="cen">Comprobante de demo: no se envía a SUNAT</p>`;
}
const ticket = (html, pie = '') => `<article class="ticket">${html}${pie}</article>`;

// Impresión de verdad (versión pública): la compu de la caja imprime sola lo que llega.
const IMP = 'illak-restaurante-demo-imprime';
let imprime = false;
try { imprime = !EN_CLAUDE && localStorage.getItem(IMP) === 'si'; } catch { /* nada */ }
const impresos = new Set(A.E.papeles.map(p => p.id));
function imprimir(html) { if (EN_CLAUDE) return; $('#impresion').innerHTML = ticket(html); window.print(); }
function imprimirNuevos() {
  const nuevos = A.E.papeles.filter(p => !impresos.has(p.id));
  nuevos.forEach(p => impresos.add(p.id));
  if (imprime && perfilDe(ruta()) === 'caja') nuevos.forEach(p => imprimir(papelHTML(p)));
  return nuevos;
}

// ---------- entrada: elegir quién usa este aparato ----------
function vistaInicio() {
  return `<section class="entrada"><h1>¿Quién usa este aparato?</h1>
      <p class="lema">Cada uno ve solo lo suyo. ${EN_CLAUDE ? 'Abre esta página en la tablet y en la compu de la caja con tu misma cuenta: lo que mandas en una sale en la otra.' : 'Abre la tablet en una ventana y la caja en otra: lo que mandas en una sale en la otra.'}</p>
      <div class="perfiles">${Object.entries(PERFILES).map(([id, p]) => `<a class="perfil p-${id}" href="#${id}"><b>${p.nombre}</b><i>${p.quien}</i>
        <ul>${p.hace.map(x => `<li>${x}</li>`).join('')}</ul>${si(p.no, `<small>${p.no}</small>`)}</a>`).join('')}</div></section>
    ${si(!EN_CLAUDE, `<p class="juntos-ir"><a class="boton prim" href="#juntos">Ver la tablet y la caja lado a lado</a></p>`)}
    <section class="recorrido"><h2>Un pedido, de la mesa a la boleta</h2><ol>
      <li><b>Tablet</b>Toca la mesa, elige los platos y «Mandar a cocina».</li>
      <li><b>Caja</b>La comanda sale sola en la ticketera. El mozo la lleva a cocina.</li>
      <li><b>Tablet</b>«Pedir la cuenta»: la precuenta sale en la caja y va a la mesa.</li>
      <li><b>Caja</b>Cobra, da la boleta y la mesa queda libre.</li>
      <li><b>Dueño</b>Ve lo vendido, y qué se quitó y por qué.</li></ol></section>
    <p class="pie">Demo: el restaurante, la carta y las cuentas son de ejemplo. ${btn('reiniciar', 'Volver a empezar la demo', {}, 'enlace')}</p>`;
}
const vistaJuntos = () => `<div class="juntos"><section><h2>Tablet de pedidos</h2><iframe src="#tablet" title="Tablet de pedidos"></iframe></section><section><h2>Caja</h2><iframe src="#caja" title="Caja"></iframe></section></div>`;

// ---------- tablet ----------
function vistaTablet() {
  const E = A.E, llevar = L.porLlevar(E), fuera = L.pedidosFuera(E);
  const avisos = E.mesas.flatMap(m => [
    ...(m.porConfirmar.length ? [`<div class="alerta"><span><b>${esc(L.tituloDe(m))} pidió desde su celular</b><br>${m.porConfirmar.map(l => `${l.cant} ${esc(l.nombre)}${si(elec(l), ` (${elec(l)})`)}`).join(', ')}</span>
      <span class="bot">${btn('confirmar-cliente', 'Confirmar y mandar', { m: m.id }, 'prim')}${btn('descartar-cliente', 'Quitar', { m: m.id })}</span></div>`] : []),
    ...(m.llama ? [`<div class="alerta"><span><b>${esc(L.tituloDe(m))} ${m.llama.motivo === 'cuenta' ? 'pide la cuenta' : 'llama al mozo'}</b><br>Hace ${hace(m.llama.hora)}, desde su celular</span>
      <span class="bot">${m.llama.motivo === 'cuenta' && m.items.length ? btn('dlg-cuenta', 'Pedir la cuenta', { m: m.id }, 'prim') : ''}${btn('atender', 'Ya fui', { m: m.id })}</span></div>`] : [])])
    .concat(llevar.map(c => `<div class="alerta listo"><span><b>${esc(c.titulo)}: listo en cocina</b><br>${c.items.map(x => `${x.cant} ${esc(x.nombre)}`).join(', ')}</span><span class="bot">${btn('entregar', 'Ya lo llevé', { c: c.id }, 'prim')}</span></div>`));
  return `<div class="cab"><h1>¿Para dónde es el pedido?</h1></div>
    ${si(avisos.length, `<div class="alertas">${avisos.join('')}</div>`)}
    <div class="fuera">${btn('dlg-nuevo', 'Para llevar', { tipo: 'llevar' }, 'grande-b')}${btn('dlg-nuevo', 'Delivery', { tipo: 'delivery' }, 'grande-b')}
      ${fuera.map(m => `<button type="button" class="abierto" data-ir="tablet-${esc(m.id)}"><b>${esc(m.nombre)}</b><span>${m.items.length ? ESTADO[L.estadoDe(m)] === 'Comiendo' ? 'En preparación' : ESTADO[L.estadoDe(m)] : 'Sin platos todavía'} · ${hace(m.abiertaEn)}</span></button>`).join('')}</div>
    <div class="piso">${L.mesasDelSalon(E).map(m => { const s = L.estadoDe(m), n = L.nuevosDe(m).length;
      return `<button type="button" class="mesa ${s}" data-ir="tablet-${esc(m.id)}" aria-label="Mesa ${esc(m.nombre)}, ${ESTADO[s]}"><span class="tabla ${formaDe(m)}">${sillas(m.sillas, formaDe(m) === 'redonda')}<span>${esc(m.nombre)}</span></span>
        ${est(s, `${ESTADO[s]}${si(m.items.length, ` · ${hace(m.abiertaEn)}`)}`)}${si(n, est('falta', 'Falta mandar'))}</button>`; }).join('')}</div>`;
}

function botonesPlatos(acc) {
  const ps = A.E.carta.filter(p => p.grupo === UI.grupo);
  return `<div class="pestanas">${L.GRUPOS.map(g => btn('grupo', esc(g), { g }, '', `aria-pressed="${UI.grupo === g}"`)).join('')}</div>
    <div class="platos">${ps.map(p => { const no = L.agotado(p);
      return btn(acc, `<b>${esc(p.nombre)}</b>${si(p.detalle, `<small>${esc(p.detalle)}</small>`)}<span>${no ? '<em>Se acabó</em>' : L.soles(p.precio)}${si(!no && p.quedan != null, ` · <em>${p.quedan === 1 ? 'queda 1' : `quedan ${p.quedan}`}</em>`)}</span>`, { prod: p.id }, 'plato', no ? 'disabled' : ''); }).join('')}</div>`;
}
function vistaPedido(m) {
  const s = L.estadoDe(m), enviados = m.items.filter(i => i.enviado), nuevos = L.nuevosDe(m), n = nuevos.reduce((a, i) => a + i.cant, 0), T = esc(L.tituloDe(m));
  const soloBebidas = nuevos.length && nuevos.every(i => i.bebida);
  const mandar = btn('mandar', soloBebidas ? `Anotar ${n === 1 ? 'la bebida' : 'las bebidas'}` : `Mandar a cocina · ${n}`, {}, 'prim');
  return `<div class="cab"><button type="button" class="volver" data-ir="tablet">← Mesas</button><h1>${T}</h1>
      ${m.tipo ? si(m.tipo === 'delivery', `<p class="suave">${esc(m.direccion)}${si(m.telefono, ` · ${esc(m.telefono)}`)}</p>`) : si(m.items.length, `<div class="paso">${btn('personas', '−', { d: -1 }, '', 'aria-label="Una persona menos"')}<b>${cuantos(m.personas, 'persona', 'personas')}</b>${btn('personas', '+', { d: 1 }, '', 'aria-label="Una persona más"')}</div>`)}
      ${si(!m.tipo && m.items.length, `<div class="der">${btn('dlg-pasar', 'Cambiar o juntar mesa')}</div>`)}</div>
    ${si(m.porConfirmar.length, `<div class="alertas"><div class="alerta"><span><b>Pidió desde su celular</b><br>${m.porConfirmar.map(l => `${l.cant} ${esc(l.nombre)}`).join(', ')}</span><span class="bot">${btn('confirmar-cliente', 'Confirmar y mandar', { m: m.id }, 'prim')}</span></div></div>`)}
    <div class="pedido"><section class="panel" aria-label="Carta">${botonesPlatos('agregar')}</section>
      <section class="panel" id="elPedido" aria-label="Pedido">
        ${si(!m.items.length, `<h2>Pedido vacío</h2><p class="suave">Toca un plato para empezar.</p>${si(m.tipo, `<div class="acciones">${btn('quitar-pedido', 'Quitar este pedido', {}, 'peligro')}</div>`)}`)}
        ${si(nuevos.length, `<h2>Por mandar</h2>${nuevos.map(it => { const notas = it.nota ? it.nota.split(' · ') : [];
          return `<div class="linea"><div class="nom">${esc(it.nombre)}${si(elec(it), `<small>${elec(it)}</small>`)}</div>
            <div class="cant">${btn('cant', '−', { i: it.id, d: -1 }, '', `aria-label="Uno menos de ${esc(it.nombre)}"`)}<b>${it.cant}</b>${btn('cant', '+', { i: it.id, d: 1 }, '', `aria-label="Uno más de ${esc(it.nombre)}"`)}</div>
            <div class="notas">${L.notasPara(it).map(x => btn('nota', x, { i: it.id, nota: x }, '', `aria-pressed="${notas.includes(x)}"`)).join('')}${btn('dlg-nota', it.libre ? esc(it.libre) : 'Escribir otra…', { i: it.id }, '', `aria-pressed="${!!it.libre}"`)}</div></div>`; }).join('')}<div class="acciones">${mandar}</div>`)}
        ${si(enviados.length, `<h2 class="${si(nuevos.length, 'sep')}">Ya pedido</h2>${enviados.map(it => `<div class="linea enviada"><div class="nom">${it.cant} ${esc(it.nombre)}${si(elec(it), `<small>${elec(it)}</small>`)}${si(L.notaDe(it), `<small class="ob">${esc(L.notaDe(it))}</small>`)}</div></div>`).join('')}<p class="suave chico">¿Hay que quitar algo que ya se mandó? Lo hace la caja, con el motivo.</p>`)}
        ${si(m.items.length, `<div class="total"><span>Total</span><b>${L.soles(L.totalDe(m.items))}</b></div>
          <div class="acciones">${s === 'cuenta' ? `<p class="bien">La precuenta ya salió en la caja. Llévala a la mesa.</p>${btn('dlg-cuenta', 'Pedirla otra vez', { m: m.id })}` : si(!nuevos.length, btn('dlg-cuenta', 'Pedir la cuenta', { m: m.id }, 'prim'))}</div>`)}
      </section></div>
    ${si(n, `<div class="barra-pedido"><span><b>${n}</b> por mandar</span><button type="button" data-acc="ver-pedido">Ver</button>${mandar}</div>`)}`;
}

// ---------- cocina ----------
function vistaCocina() {
  const pend = A.E.comandas.filter(c => !c.listo).sort((a, b) => a.hora - b.hora);
  return `<div class="cab"><h1>${pend.length ? cuantos(pend.length, 'comanda por sacar', 'comandas por sacar') : 'Cocina al día'}</h1><p class="suave">Primero lo que más espera. Las bebidas no llegan aquí: las sirve el mozo.</p></div>
    ${pend.length ? `<div class="comandas">${pend.map(c => { const m = minutos(c.hora);
      return ticket(papelHTML({ ...c, tipo: 'comanda' }), `<p class="cen"><span class="espera ${m < 10 ? 'ok' : m < 20 ? 'medio' : 'tarde'}">Espera ${hace(c.hora)}</span></p>${btn('listo', 'Listo: que lo lleven', { c: c.id }, 'prim')}`); }).join('')}</div>` : '<p class="vacio">No hay platos por sacar.</p>'}`;
}

// ---------- caja ----------
function vistaCaja(id) {
  const E = A.E, orden = { cuenta: 0, comiendo: 1 }, sinLlevar = E.papeles.filter(p => !p.llevado);
  const abiertas = E.mesas.filter(m => m.items.length).sort((a, b) => orden[L.estadoDe(a)] - orden[L.estadoDe(b)] || a.abiertaEn - b.abiertaEn);
  const m = id && mesaPorId(id), angosto = matchMedia('(max-width:900px)').matches;
  const lista = `<section aria-label="Pedidos abiertos">${si(sinLlevar.length, `<button type="button" class="hay-papeles" data-ir="caja-papeles"><b>${cuantos(sinLlevar.length, 'papel por llevar', 'papeles por llevar')}</b><span>${sinLlevar.slice(-3).reverse().map(p => `${p.tipo === 'comanda' ? 'Comanda' : p.tipo === 'precuenta' ? 'Precuenta' : 'Anulación'} ${esc(p.titulo)}`).join(' · ')}</span></button>`)}
    ${abiertas.length ? `<div class="lista-mesas">${abiertas.map(x => { const s = L.estadoDe(x);
      return `<button type="button" class="fila-mesa" data-ir="caja-${esc(x.id)}" aria-current="${x === m}"><span><b>${esc(L.tituloDe(x))}</b><br>${est(s, `${x.tipo && s === 'comiendo' ? 'En preparación' : ESTADO[s]} · ${hace(x.abiertaEn)}`)}</span><b>${L.soles(L.faltaPagar(x))}</b></button>`; }).join('')}</div>` : '<p class="vacio">No hay pedidos por cobrar.</p>'}</section>`;
  const panel = m?.items.length ? panelCobro(m) : `<p class="vacio">${id ? 'Ese pedido ya se cobró.' : 'Elige una mesa para cobrarla.'}</p>`;
  return `<div class="cab">${si(id && angosto, '<button type="button" class="volver" data-ir="caja">← Pedidos</button>')}<h1>${m ? esc(L.tituloDe(m)) : 'Por cobrar'}</h1></div>
    <div class="caja">${id && angosto ? '' : lista}${id || !angosto ? `<section class="panel">${panel}</section>` : ''}</div>`;
}
function cobroDe(m) {
  if (!UI.cobro[m.id]) {
    const c = m.cuenta || {};
    UI.cobro[m.id] = { medio: c.medio || '', comprobante: c.comprobante || 'boleta', modo: c.entre > 1 ? 'partes' : 'todo', entre: c.entre > 1 ? c.entre : 2, sel: {} };
    if (UI.fDe !== m.id) Object.assign(UI.f, { recibe: '', otro: '', documento: c.documento || '', razon: c.razonSocial || '' });
    UI.fDe = m.id;
  }
  return UI.cobro[m.id];
}
function datosCobro(m) {
  const C = cobroDe(m), falta = L.faltaPagar(m);
  const monto = C.modo === 'partes' ? L.partes(falta, C.entre)[0] : C.modo === 'otro' ? (L.leerSoles(UI.f.otro) ?? 0) : null;
  return { medio: C.medio, comprobante: C.comprobante, recibe: L.leerSoles(UI.f.recibe), documento: (UI.f.documento || '').trim(), razonSocial: UI.f.razon || '', monto, seleccion: C.modo === 'platos' ? C.sel : null };
}
function panelCobro(m) {
  const C = cobroDe(m), d = datosCobro(m), cobra = L.porCobrar(m, d), falta = L.faltaPagar(m), no = L.faltaParaCobrar(m, d), v = L.vuelto(cobra, d.recibe), pagado = L.pagadoDe(m);
  const parcial = cobra > 0 && cobra < falta && C.modo !== 'platos';
  return `<div class="renglones">${m.items.map(it => `<div class="linea"><div class="nom">${it.cant} ${esc(it.nombre)}${si(elec(it), `<small>${elec(it)}</small>`)}${si(!it.enviado, '<small class="ob">Todavía no se manda</small>')}</div><div class="sub">${L.soles(L.subtotal(it))} ${si(it.enviado, btn('dlg-anular', 'Quitar', { i: it.id }, 'mini', `aria-label="Quitar ${esc(it.nombre)}"`))}</div></div>`).join('')}</div>
    ${m.pagos.map((p, i) => `<div class="pago"><span>Pago ${i + 1} · ${p.medio}</span><b>− ${L.soles(p.monto)}</b></div>`).join('')}
    <div class="total"><span>${pagado ? 'Falta pagar' : 'Total'}</span><b>${L.soles(falta)}</b></div>
    ${si(m.cuenta?.medio || m.cuenta?.documento, `<p class="bien">El mozo avisó: ${[m.cuenta?.medio && `paga con ${m.cuenta.medio}`, m.cuenta?.documento && `${m.cuenta.comprobante} a ${esc(m.cuenta.documento)}`].filter(Boolean).join(', ')}</p>`)}
    ${si(!m.pideCuenta && !L.nuevosDe(m).length, `<div class="acciones">${btn('precuenta', 'Sacar la precuenta')}</div>`)}
    <div class="secc"><h3>¿Cómo se reparten?</h3>${opciones('modo', [['todo', 'Todo junto'], ['partes', 'Partes iguales'], ...(m.pagos.length ? [] : [['platos', 'Cada uno lo suyo']]), ['otro', 'Otro monto']], C.modo)}
      ${si(C.modo === 'partes', `<div class="paso reparto">${btn('entre', '−', { d: -1 }, '', 'aria-label="Entre menos"')}<b>${pagado ? 'Faltan' : 'Entre'} ${C.entre}</b>${btn('entre', '+', { d: 1 }, '', 'aria-label="Entre más"')}<span>${L.soles(cobra)} cada uno</span></div>`)}
      ${si(C.modo === 'platos', `<p class="suave">Marca lo de esta persona. Se le da su propio comprobante.</p>${m.items.map(it => `<div class="linea"><div class="nom">${esc(it.nombre)}${si(elec(it), `<small>${elec(it)}</small>`)}</div><div class="cant">${btn('sel', '−', { i: it.id, d: -1 }, '', `aria-label="Uno menos de ${esc(it.nombre)}"`)}<b>${C.sel[it.id] || 0} de ${it.cant}</b>${btn('sel', '+', { i: it.id, d: 1 }, '', `aria-label="Uno más de ${esc(it.nombre)}"`)}</div></div>`).join('')}`)}
      ${si(C.modo === 'otro', campo('otro', '¿Cuánto paga ahora?', 'inputmode="decimal" placeholder="Ej. 50"'))}</div>
    <div class="secc"><h3>¿Con qué paga?</h3>${opciones('medio', L.MEDIOS.map(x => [x, x]), C.medio)}
      ${si(C.medio === 'EFECTIVO', `${campo('recibe', '¿Con cuánto paga?', 'inputmode="decimal" placeholder="Ej. 100"')}<div data-vivo="rapidos" class="rapidos">${cobra > 0 ? L.montosRapidos(cobra).map(x => btn('rapido', x === cobra ? 'Exacto' : L.soles(x), { v: x })).join('') : ''}</div>
        <div data-vivo="vuelto" class="vuelto ${si(v < 0, 'falta')}"><span>${v != null && v < 0 ? 'Falta' : 'Vuelto'}</span><b>${v == null || !(cobra > 0) ? '—' : L.soles(Math.abs(v))}</b></div>`)}</div>
    <div class="secc"><h3>Comprobante</h3>${opciones('comp', L.COMPROBANTES.map(x => [x.id, x.nombre]), C.comprobante)}
      ${si(C.comprobante !== 'nota', campo('documento', C.comprobante === 'factura' ? 'RUC del cliente' : 'DNI del cliente (si lo pide)', 'inputmode="numeric" maxlength="11"'))}${si(C.comprobante === 'factura', campo('razon', 'Razón social'))}</div>
    <p class="falta-msg" data-vivo="falta">${no}</p>
    <div class="acciones" data-vivo="cobrar">${btn('cobrar', cobra > 0 ? `Cobrar ${L.soles(cobra)}${parcial ? ' y seguir' : ''}` : 'Cobrar', {}, 'prim', `id="btnCobrar" ${no ? 'disabled' : ''}`)}</div>`;
}
function vistaPapeles() {
  const ps = [...A.E.papeles].reverse(), hay = ps.filter(p => !p.llevado), ya = ps.filter(p => p.llevado).slice(0, 6);
  const uno = p => ticket(papelHTML(p), `<div class="acciones">${p.llevado ? '' : btn('papel', p.tipo === 'precuenta' ? 'Ya fue a la mesa' : 'Ya fue a cocina', { p: p.id }, 'prim')}${si(!EN_CLAUDE, btn('imprimir', 'Imprimir', { p: p.id }))}</div>`);
  return `<div class="cab"><h1>Papeles</h1><p class="suave">Lo que manda la tablet sale aquí. El mozo pasa por la caja y lo lleva.</p>
      ${si(!EN_CLAUDE, `<div class="der">${btn('imprime', imprime ? 'Imprime solo: SÍ' : 'Imprime solo: NO', {}, '', `aria-pressed="${imprime}"`)}</div>`)}</div>
    ${hay.length ? `<div class="comandas">${hay.map(uno).join('')}</div>` : '<p class="vacio">Nada por llevar.</p>'}
    ${si(ya.length, `<h2 class="sep">Los últimos que ya se llevaron</h2><div class="comandas ya">${ya.map(uno).join('')}</div>`)}`;
}

// ---------- la carta (caja: qué se acabó · dueño: todo) ----------
function vistaCarta(dueno) {
  return `<div class="cab"><h1>${dueno ? 'La carta' : 'Carta de hoy'}</h1><p class="suave">${dueno ? 'Lo que cambies aquí cambia al momento en la tablet. Lo ya pedido conserva su precio.' : 'Marca lo que se acabó: en la tablet ya no se podrá pedir.'}</p>${si(dueno, `<div class="der">${btn('dlg-plato', 'Agregar plato', {}, 'prim')}</div>`)}</div>
    ${L.GRUPOS.map(g => `<section class="panel grupo"><h2>${g}</h2>${A.E.carta.filter(p => p.grupo === g).map(p => `<div class="carta-f"><div class="nom">${esc(p.nombre)}<small>${L.soles(p.precio)}${si(p.quedan > 0, ` · ${p.quedan === 1 ? 'queda 1' : `quedan ${p.quedan}`}`)}</small></div>
      <div class="bot">${p.opciones.length ? '' : btn('agotar', L.agotado(p) ? 'SE ACABÓ' : 'Hay', { prod: p.id }, L.agotado(p) ? 'no-hay' : 'hay', `aria-label="${esc(p.nombre)}: ${L.agotado(p) ? 'se acabó' : 'hay'}. Tocar para cambiar"`)}${si(!p.opciones.length, btn('dlg-quedan', 'Quedan…', { prod: p.id }))}${si(dueno, btn('dlg-editar', 'Cambiar', { prod: p.id }))}</div>
      ${p.opciones.map((o, i) => `<div class="ops"><b>${esc(o.nombre)}</b>${o.de.map(x => btn('opcion', `${esc(x.nombre)}${si(x.agotado, ' · se acabó')}`, { prod: p.id, g: i, n: x.nombre }, x.agotado ? 'no-hay' : '', `aria-pressed="${!x.agotado}"`)).join('')}${si(dueno, btn('dlg-opciones', 'Cambiar', { prod: p.id, g: i }, 'enlace'))}</div>`).join('')}</div>`).join('')}</section>`).join('')}`;
}

// ---------- dueño ----------
function vistaDia() {
  const E = A.E, r = L.resumenDelDia(E), mx = (xs, f) => Math.max(1, ...xs.map(f));
  const barras = (xs, max) => xs.map(([a, n, t]) => `<div class="barra-f"><div class="et"><span>${esc(a)}</span><span>${t}</span></div><div class="pista"><i style="width:${(n / max) * 100}%"></i></div></div>`).join('');
  return `<div class="cab"><div><p class="suave">Vendido hoy</p><p class="grande">${L.soles(r.total)}</p></div></div>
    <div class="cifras"><div><b>${r.cuentas}</b><span>cuentas cobradas</span></div><div><b>${L.soles(r.promedio)}</b><span>por cuenta, en promedio</span></div><div><b>${L.soles(r.enMesas)}</b><span>todavía sin cobrar</span></div><div class="${si(r.anulado, 'ojo')}"><b>${L.soles(r.anulado)}</b><span>se quitó después de mandarlo</span></div></div>
    <div class="dos"><section class="panel"><h2>Cómo pagaron</h2>${barras(r.porMedio.map(x => [x.medio, x.total, L.soles(x.total)]), mx(r.porMedio, x => x.total))}</section>
      <section class="panel"><h2>Lo más pedido</h2>${r.masPedidos.length ? barras(r.masPedidos.map(x => [x.nombre, x.cant, x.cant]), mx(r.masPedidos, x => x.cant)) : '<p class="suave">Todavía nada.</p>'}</section></div>
    ${si(E.anulados.length, `<section class="panel secc"><h2>Lo que se quitó, y por qué</h2>${[...E.anulados].reverse().map(a => `<div class="linea"><div class="nom">${a.cant} ${esc(a.nombre)}<small>${esc(a.mesa)} · ${hora(a.hora)} · ${esc(a.motivo)}</small></div><div class="sub">${L.soles(a.monto)}</div></div>`).join('')}</section>`)}
    <section class="panel secc"><h2>Cuentas cobradas</h2>${[...E.ventas].reverse().map(v => `<button type="button" class="venta" data-acc="ver-venta" data-v="${esc(v.id)}"><span><b>${esc(v.mesa)}</b><small>${hora(v.hora)} · ${esc(v.numero)}</small></span><span><b>${L.soles(v.total)}</b><small>${[...new Set(v.pagos.map(p => p.medio))].join(' + ')}</small></span></button>`).join('')}</section>`;
}
const vistaMesas = () => `<div class="cab"><h1>Las mesas</h1><p class="suave">Ponles el nombre que usan en tu local.</p><div class="der">${btn('agregar-mesa', 'Agregar mesa', {}, 'prim')}</div></div>
  <section class="panel editar">${L.mesasDelSalon(A.E).map(m => `<div class="fila"><label>Mesa <input id="mesa-${esc(m.id)}" data-renombrar="${esc(m.id)}" value="${esc(m.nombre)}"></label>
    <div class="paso">${btn('sillas', '−', { m: m.id, d: -1 }, '', 'aria-label="Una silla menos"')}<b>${cuantos(m.sillas, 'silla', 'sillas')}</b>${btn('sillas', '+', { m: m.id, d: 1 }, '', 'aria-label="Una silla más"')}</div>${btn('quitar-mesa', 'Quitar', { m: m.id }, 'peligro')}</div>`).join('')}</section>`;

// ---------- celular del cliente ----------
function vistaCliente(id) {
  const m = mesaPorId(id);
  if (!m) return `<div class="cab"><h1>¿Qué mesa eres?</h1><p class="suave">En el local, el código QR pegado en la mesa ya lo sabe. Aquí tócala.</p></div><div class="numeros">${L.mesasDelSalon(A.E).map(x => `<button type="button" data-ir="cliente-${esc(x.id)}">${esc(x.nombre)}</button>`).join('')}</div>`;
  const cant = UI.carrito.reduce((s, l) => s + l.cant, 0), tot = UI.carrito.reduce((s, l) => s + l.cant * (L.producto(A.E, l.prod)?.precio || 0), 0);
  return `<div class="cel"><div class="cab"><h1>Mesa ${esc(m.nombre)}</h1><p class="suave">La Sazón</p></div>
    ${si(m.porConfirmar.length, `<p class="bien">Tu pedido está con el mozo: ${m.porConfirmar.map(l => `${l.cant} ${esc(l.nombre)}`).join(', ')}.</p>`)}
    <div class="acciones">${m.llama ? '<p class="bien">Ya avisamos al mozo.</p>' : btn('llamar', 'Llamar al mozo', { v: 'mozo' }) + si(m.items.length, btn('llamar', 'Pedir la cuenta', { v: 'cuenta' }))}</div>
    <section class="panel secc">${botonesPlatos('carrito')}</section>
    ${si(UI.carrito.length, `<section class="panel secc"><h2>Tu pedido</h2>${UI.carrito.map((l, i) => `<div class="linea"><div class="nom">${esc(L.producto(A.E, l.prod)?.nombre)}${si(elec(l), `<small>${elec(l)}</small>`)}</div><div class="cant">${btn('carro', '−', { i, d: -1 }, '', 'aria-label="Uno menos"')}<b>${l.cant}</b>${btn('carro', '+', { i, d: 1 }, '', 'aria-label="Uno más"')}</div></div>`).join('')}
      <div class="total"><span>Total</span><b>${L.soles(tot)}</b></div><div class="acciones">${btn('enviar-cliente', `Enviar al mozo · ${cant}`, {}, 'prim')}</div></section>`)}
    ${si(m.items.length, `<section class="panel secc"><h2>Ya en tu mesa</h2>${m.items.filter(i => i.enviado).map(it => `<div class="linea"><div class="nom">${it.cant} ${esc(it.nombre)}</div><div class="sub">${L.soles(L.subtotal(it))}</div></div>`).join('')}<div class="total"><span>Van</span><b>${L.soles(L.totalDe(m.items))}</b></div></section>`)}</div>`;
}

// ---------- diálogos ----------
const DLG = {
  nuevo: d => `<h2 id="dlgT">${d.para === 'llevar' ? 'Para llevar' : 'Delivery'}</h2>${campo('nCliente', '¿A nombre de quién?')}${campo('nTel', 'Celular (si lo da)', 'inputmode="tel"')}${si(d.para === 'delivery', campo('nDir', 'Dirección y referencia'))}<div class="acciones">${btn('nuevo-ok', 'Elegir los platos', {}, 'prim')}${btn('cerrar', 'Cancelar')}</div>`,
  elegir: d => { const p = L.producto(A.E, d.prod); if (!p) return ''; const lleno = p.opciones.every((_, i) => d.el[i]);
    return `<h2 id="dlgT">${esc(p.nombre)}</h2>${p.opciones.map((o, i) => `<h3>${esc(o.nombre)}</h3><div class="opciones col">${o.de.map(x => btn('elige', `${esc(x.nombre)}${si(x.agotado, ' · se acabó')}`, { g: i, n: x.nombre }, '', `aria-pressed="${d.el[i] === x.nombre}" ${x.agotado ? 'disabled' : ''}`)).join('')}</div>`).join('')}
      <div class="paso reparto">${btn('dlg-cant', '−', { d: -1 }, '', 'aria-label="Uno menos"')}<b>${cuantos(d.cant, 'igual', 'iguales')}</b>${btn('dlg-cant', '+', { d: 1 }, '', 'aria-label="Uno más"')}</div>
      <div class="acciones">${btn('elegir-ok', 'Agregar', {}, 'prim', lleno ? '' : 'disabled')}${btn('cerrar', 'Cancelar')}</div>`; },
  nota: () => `<h2 id="dlgT">Escribir una nota</h2>${campo('nLibre', 'Así sale en la comanda', 'maxlength="80" placeholder="Ej. la yuca aparte"')}<div class="acciones">${btn('nota-ok', 'Guardar', {}, 'prim')}${btn('cerrar', 'Cancelar')}</div>`,
  mandado: d => `<h2 id="dlgT">${d.comanda ? 'La comanda salió en la caja' : 'Anotado en la cuenta'}</h2>${si(d.comanda, `<p>Recógela y llévala a cocina.</p>${d.comanda ? ticket(papelHTML({ ...d.comanda, tipo: 'comanda' })) : ''}`)}
    ${si(d.bebidas.length, `<p class="bien">Las bebidas las sirves tú: ${d.bebidas.map(b => `${b.cant} ${esc(b.nombre)}${si(b.nota, ` (${esc(b.nota)})`)}`).join(', ')}</p>`)}<div class="acciones">${btn('mandado-ok', 'Listo', {}, 'prim')}</div>`,
  cuenta: d => { const m = mesaPorId(d.m); if (!m) return '';
    return `<h2 id="dlgT">La cuenta de ${esc(L.tituloDe(m))}: ${L.soles(L.faltaPagar(m))}</h2><p class="suave">La precuenta sale en la caja. Si el cliente ya te dijo, avísale a la caja:</p>
      <h3>¿Con qué paga?</h3>${opciones('d-medio', [['', 'No sé'], ...L.MEDIOS.map(x => [x, x])], d.medio)}
      <h3>¿Entre cuántos?</h3><div class="paso reparto">${btn('dlg-entre', '−', { d: -1 }, '', 'aria-label="Entre menos"')}<b>${d.entre === 1 ? 'Todo junto' : `Entre ${d.entre}`}</b>${btn('dlg-entre', '+', { d: 1 }, '', 'aria-label="Entre más"')}</div>
      <h3>¿Boleta o factura?</h3>${opciones('d-comp', [['boleta', 'Boleta'], ['factura', 'Factura']], d.comprobante)}${campo('cDoc', d.comprobante === 'factura' ? 'RUC' : 'DNI (si lo da)', 'inputmode="numeric" maxlength="11"')}${si(d.comprobante === 'factura', campo('cRazon', 'Razón social'))}
      <div class="acciones">${btn('cuenta-ok', 'Sacar la precuenta', {}, 'prim')}${btn('cerrar', 'Cancelar')}</div>`; },
  pasar: d => `<h2 id="dlgT">¿A qué mesa pasa?</h2><p class="suave">Si la mesa ya tiene pedido, las dos quedan en una sola cuenta.</p><div class="numeros">${L.mesasDelSalon(A.E).filter(m => m.id !== d.m).map(m => btn('pasar', `${esc(m.nombre)}<small>${m.items.length ? 'Juntar' : 'Libre'}</small>`, { a: m.id }, m.items.length ? 'junta' : '')).join('')}</div><div class="acciones">${btn('cerrar', 'Cancelar')}</div>`,
  anular: d => { const it = mesaPorId(d.m)?.items.find(x => x.id === d.i); if (!it) return '';
    return `<h2 id="dlgT">Quitar ${esc(it.nombre)}</h2>${si(it.cant > 1, `<div class="paso reparto">${btn('dlg-cant', '−', { d: -1 }, '', 'aria-label="Uno menos"')}<b>${d.cant} de ${it.cant}</b>${btn('dlg-cant', '+', { d: 1 }, '', 'aria-label="Uno más"')}</div>`)}
      <h3>¿Por qué? El dueño lo ve en su día.</h3><div class="opciones col">${L.MOTIVOS.map(x => btn('anular', x, { v: x })).join('')}</div><div class="acciones">${btn('cerrar', 'Cancelar')}</div>`; },
  cobrado: d => `<h2 id="dlgT">${d.quedan ? 'Cobrado. La mesa sigue con lo que falta' : `Cobrado. ${esc(d.v.mesa)} ${/^Mesa /.test(d.v.mesa) ? 'queda libre' : 'está pagado'}`}</h2>${d.vuelto > 0 ? `<div class="vuelto"><span>Dale de vuelto</span><b>${L.soles(d.vuelto)}</b></div>` : ''}${ticket(comprobanteHTML(d.v))}<div class="acciones">${btn('cobrado-ok', 'Listo', {}, 'prim')}${si(!EN_CLAUDE, btn('imprimir-venta', 'Imprimir', { v: d.v.id }))}</div>`,
  venta: d => { const v = A.E.ventas.find(x => x.id === d.v); return v ? `<h2 id="dlgT">${esc(v.numero)}</h2>${ticket(comprobanteHTML(v))}<div class="acciones">${btn('cerrar', 'Cerrar', {}, 'prim')}</div>` : ''; },
  quedan: d => `<h2 id="dlgT">¿Cuántos quedan de ${esc(L.producto(A.E, d.prod)?.nombre)}?</h2>${campo('nQuedan', 'Se descuenta solo con cada pedido', 'inputmode="numeric" placeholder="Ej. 8"')}<div class="acciones">${btn('quedan-ok', 'Guardar', {}, 'prim')}${btn('quedan-no', 'No llevar la cuenta')}</div>`,
  plato: d => `<h2 id="dlgT">${d.prod ? 'Cambiar plato' : 'Agregar plato'}</h2>${campo('pNombre', 'Nombre')}${campo('pPrecio', 'Precio en soles', 'inputmode="decimal" placeholder="Ej. 25.00"')}${si(!d.prod, `<h3>¿Dónde va?</h3>${opciones('d-grupo', L.GRUPOS.map(x => [x, x]), d.grupo)}`)}<div class="acciones">${btn('plato-ok', 'Guardar', {}, 'prim')}${d.prod ? btn('quitar-plato', 'Quitar de la carta', {}, 'peligro') : ''}${btn('cerrar', 'Cancelar')}</div>`,
  opciones: d => { const o = L.producto(A.E, d.prod)?.opciones[d.g]; if (!o) return '';
    return `<h2 id="dlgT">${esc(o.nombre)} de hoy</h2>${o.de.map(x => `<div class="linea"><div class="nom">${esc(x.nombre)}</div>${btn('opcion-quitar', 'Quitar', { n: x.nombre })}</div>`).join('')}${campo('nOpcion', 'Agregar otro')}<div class="acciones">${btn('opcion-ok', 'Agregar', {}, 'prim')}${btn('cerrar', 'Listo')}</div>`; },
};
let focoAntes = null;
function abrir(tipo, d = {}, f = {}) { if (!UI.dlg) focoAntes = document.activeElement?.id; Object.assign(UI.f, f); UI.dlg = { tipo, ...d }; pintar(); (dlg.querySelector('input') || dlg.querySelector('.prim:not(:disabled)') || dlg.querySelector('button'))?.focus(); }
function cerrar() { UI.dlg = null; pintar(); if (focoAntes) document.getElementById(focoAntes)?.focus(); }

// ---------- pintar ----------
function htmlVista(r) {
  const p = perfilDe(r), id = r.includes('-') ? idDe(r) : null;
  if (p === 'tablet') { const m = id && mesaPorId(id); return m ? vistaPedido(m) : vistaTablet(); }
  if (p === 'caja') return id === 'papeles' ? vistaPapeles() : id === 'carta' ? vistaCarta(false) : vistaCaja(id);
  if (p === 'cocina') return vistaCocina();
  if (p === 'dueno') return id === 'carta' ? vistaCarta(true) : id === 'salon' ? vistaMesas() : vistaDia();
  if (p === 'cliente') return vistaCliente(id);
  return r === 'juntos' && !EN_CLAUDE ? vistaJuntos() : vistaInicio();
}
const NUBE = { si: 'Conectado con tus otros aparatos', conectando: 'Conectando…', error: 'Sin conexión: sigue en este aparato' };
function htmlBarra(r) {
  const p = perfilDe(r), P = PERFILES[p], papeles = A.E.papeles.filter(x => !x.llevado).length;
  if (!P) return '<span class="marca"><b>La Sazón</b><small>Demo de ILLAK Restaurante</small></span>';
  const activo = ['papeles', 'carta', 'salon'].includes(idDe(r)) ? r : p;
  return `<span class="marca"><b>${P.nombre}</b><small>${NUBE[A.nube] ? `<i class="nube ${A.nube}"></i>${NUBE[A.nube]}` : 'La Sazón'}</small></span>
    ${si(P.menu.length, `<nav class="menu" aria-label="Secciones">${P.menu.map(([h, t]) => `<a href="#${h}" ${h === activo ? 'aria-current="page"' : ''}>${t}${si(h === 'caja-papeles' && papeles, `<i class="globo">${papeles}</i>`)}</a>`).join('')}</nav>`)}<a class="cambiar" href="#inicio">Cambiar perfil</a>`;
}
const pintado = new Map();
function poner(el, html) {
  if (pintado.get(el) === html) return;
  const f = document.activeElement, dentro = el.contains(f) && f.id;
  // Mientras se escribe no se toca la casilla (el teclado del celular se cerraría): solo lo que depende de ella.
  if (dentro && f.tagName === 'INPUT' && UI.escribe) {
    const t = document.createElement('template'); t.innerHTML = html;
    el.querySelectorAll('[data-vivo]').forEach(x => { const y = t.content.querySelector(`[data-vivo="${x.dataset.vivo}"]`); if (y) x.replaceWith(y); });
    pintado.delete(el); return;
  }
  const alto = el.scrollTop;
  el.innerHTML = html; pintado.set(el, html); el.scrollTop = alto;
  if (dentro) document.getElementById(dentro)?.focus();
}
function pintar() {
  const r = ruta(), p = perfilDe(r);
  document.body.className = `perfil-${p || r}`;
  poner($('#barra'), htmlBarra(r));
  poner(vista, htmlVista(r));
  const h = UI.dlg ? DLG[UI.dlg.tipo](UI.dlg) : '';
  if (!h) UI.dlg = null;
  poner(dlg, h); capa.hidden = !h;
  document.querySelector('.barra').inert = !!h; vista.inert = !!h;
  document.title = p ? `${PERFILES[p].nombre} · ILLAK Restaurante` : 'ILLAK Restaurante · demo';
}
// Algo cambió en otro aparato o ventana.
let abajo = false, espera = false;
function alLlegar() {
  const nuevos = imprimirNuevos(), r = ruta();
  if (nuevos.length && perfilDe(r) === 'caja') { const p = nuevos.at(-1); avisar(`Salió ${p.tipo === 'precuenta' ? 'la precuenta' : p.tipo === 'comanda' ? 'una comanda' : 'una anulación'}: ${p.titulo}`); }
  if (abajo) { espera = true; return; } // con el dedo encima de un botón no se mueve nada
  const f = document.activeElement; UI.escribe = f?.tagName === 'INPUT'; pintar(); UI.escribe = false;
}
addEventListener('pointerdown', () => { abajo = true; }, true);
for (const x of ['pointerup', 'pointercancel']) addEventListener(x, () => { abajo = false; if (espera) { espera = false; setTimeout(alLlegar, 60); } }, true);

let antes = ruta();
addEventListener('hashchange', () => { if (ruta() !== antes) { antes = ruta(); UI.dlg = null; UI.cobro = {}; UI.fDe = null; UI.carrito = []; scrollTo(0, 0); } pintar(); vista.focus({ preventScroll: true }); });

// ---------- acciones ----------
const mover = (n, d, min, max) => Math.min(max, Math.max(min, n + Number(d)));
function elegirOPoner(prod, listo) { const p = L.producto(A.E, prod); if (!p) return; if (p.opciones.length) abrir('elegir', { prod, el: [], cant: 1 }); else listo(prod, [], 1); }
function alCarrito(prod, eleccion, cant) { const y = UI.carrito.find(l => l.prod === prod && l.eleccion.join() === eleccion.join()); if (y) y.cant += cant; else UI.carrito.push({ prod, eleccion, cant }); UI.dlg = null; pintar(); }
const ACC = {
  cerrar: () => cerrar(),
  reiniciar() { const id = A.reiniciar(); UI.cobro = {}; A.E.papeles.forEach(p => impresos.add(p.id)); pintar(); avisar('La demo volvió a empezar.', { paso: id }); },
  grupo(d) { UI.grupo = d.g; pintar(); },
  'ver-pedido': () => $('#elPedido')?.scrollIntoView({ behavior: 'smooth' }),
  // tablet
  'dlg-nuevo': d => abrir('nuevo', { para: d.tipo }, { nCliente: '', nTel: '', nDir: '' }),
  'nuevo-ok'() { const r = hacer('nuevoPedido', UI.dlg.para, { cliente: UI.f.nCliente, telefono: UI.f.nTel, direccion: UI.f.nDir }); if (r) { UI.dlg = null; ir(`tablet-${r.res.id}`); } },
  'quitar-pedido'(d, id) { if (hacer('quitarPedido', id)) ir('tablet'); },
  agregar: (d, id) => elegirOPoner(d.prod, (p, e, c) => hacer('agregar', id, p, e, c)),
  elige(d) { UI.dlg.el[d.g] = d.n; pintar(); },
  'elegir-ok'(d, id) { const { prod, el, cant } = UI.dlg; if (perfilDe(ruta()) === 'cliente') return alCarrito(prod, el, cant); if (hacer('agregar', id, prod, el, cant)) cerrar(); },
  'dlg-cant'(d, id) { const it = UI.dlg.tipo === 'anular' && mesaPorId(id)?.items.find(x => x.id === UI.dlg.i); UI.dlg.cant = mover(UI.dlg.cant, d.d, 1, it ? it.cant : 30); pintar(); },
  cant: (d, id) => hacer('cambiarCantidad', id, d.i, Number(d.d)),
  nota: (d, id) => hacer('alternarNota', id, d.i, d.nota),
  'dlg-nota'(d, id) { const it = mesaPorId(id)?.items.find(x => x.id === d.i); if (it) abrir('nota', { i: d.i }, { nLibre: it.libre }); },
  'nota-ok'(d, id) { if (hacer('escribirNota', id, UI.dlg.i, UI.f.nLibre)) cerrar(); },
  mandar(d, id) { const r = hacer('mandar', id); if (r?.res) abrir('mandado', r.res); },
  'mandado-ok'() { UI.dlg = null; ir('tablet'); },
  personas: (d, id) => hacer('cambiarPersonas', id, Number(d.d)),
  'dlg-pasar': (d, id) => abrir('pasar', { m: id }),
  pasar(d) { const de = mesaPorId(UI.dlg.m), a = mesaPorId(d.a), r = hacer('pasar', de.id, a.id); if (!r) return; UI.dlg = null; ir(`tablet-${a.id}`); avisar(r.res ? `Mesas ${de.nombre} y ${a.nombre} juntas en la ${a.nombre}.` : `La mesa ${de.nombre} pasó a la ${a.nombre}.`, { paso: r.id }); },
  'dlg-cuenta'(d) { const c = mesaPorId(d.m)?.cuenta; abrir('cuenta', { m: d.m, medio: c?.medio || '', comprobante: c?.comprobante === 'factura' ? 'factura' : 'boleta', entre: c?.entre || 1 }, { cDoc: c?.documento || '', cRazon: c?.razonSocial || '' }); },
  'd-medio'(d) { UI.dlg.medio = d.v; pintar(); }, 'd-comp'(d) { UI.dlg.comprobante = d.v; pintar(); }, 'd-grupo'(d) { UI.dlg.grupo = d.v; pintar(); },
  'dlg-entre'(d) { UI.dlg.entre = mover(UI.dlg.entre, d.d, 1, 20); pintar(); },
  'cuenta-ok'() { const x = UI.dlg, m = mesaPorId(x.m), t = L.tituloDe(m), r = hacer('pedirCuenta', x.m, { medio: x.medio, comprobante: x.comprobante, documento: UI.f.cDoc, razonSocial: UI.f.cRazon, entre: x.entre }); if (r) { UI.dlg = null; ir('tablet'); avisar(`La precuenta de ${t} salió en la caja. Llévala con el cliente.`, { paso: r.id }); } },
  'confirmar-cliente'(d) { if (!hacer('confirmarCliente', d.m)) return; const r = hacer('mandar', d.m); if (r?.res) abrir('mandado', r.res); },
  'descartar-cliente': d => hacerYAvisar('Pedido del celular quitado.', 'descartarCliente', d.m),
  atender: d => hacer('atender', d.m),
  entregar: d => hacerYAvisar('Entregado.', 'entregar', d.c),
  // cocina
  listo(d) { const c = A.E.comandas.find(x => x.id === d.c); hacerYAvisar(`${c?.titulo}: listo. Ya le avisa a la tablet.`, 'marcarListo', d.c); },
  // caja
  papel: d => hacerYAvisar('Papel llevado.', 'llevarPapel', d.p),
  imprime() { imprime = !imprime; try { localStorage.setItem(IMP, imprime ? 'si' : 'no'); } catch { /* nada */ } pintar(); avisar(imprime ? 'Desde ahora esta compu imprime sola lo que llegue.' : 'Esta compu ya no imprime sola.'); },
  imprimir(d) { const p = A.E.papeles.find(x => x.id === d.p); if (p) imprimir(papelHTML(p)); },
  'imprimir-venta'(d) { const v = A.E.ventas.find(x => x.id === d.v); if (v) imprimir(comprobanteHTML(v)); },
  precuenta(d, id) { const r = hacer('pedirCuenta', id, mesaPorId(id).cuenta || {}); if (r) { avisar('La precuenta está en Papeles.', { paso: r.id }); } },
  'dlg-anular': (d, id) => abrir('anular', { m: id, i: d.i, cant: 1 }),
  anular(d, id) { const { i, cant } = UI.dlg, r = hacer('anular', id, i, cant, d.v); if (r) { cerrar(); avisar('Quitado. El dueño lo verá en su día.', { paso: r.id }); } },
  modo(d, id) { UI.cobro[id].modo = d.v; UI.f.recibe = ''; pintar(); },
  entre(d, id) { UI.cobro[id].entre = mover(UI.cobro[id].entre, d.d, 1, 20); pintar(); },
  sel(d, id) { const it = mesaPorId(id).items.find(x => x.id === d.i), s = UI.cobro[id].sel; s[d.i] = mover(s[d.i] || 0, d.d, 0, it.cant); pintar(); },
  medio(d, id) { UI.cobro[id].medio = d.v; pintar(); if (d.v === 'EFECTIVO') $('#recibe')?.focus(); },
  rapido(d) { UI.f.recibe = (Number(d.v) / 100).toFixed(2); pintar(); },
  comp(d, id) { UI.cobro[id].comprobante = d.v; pintar(); },
  cobrar(d, id) {
    const C = UI.cobro[id], datos = datosCobro(mesaPorId(id)), r = hacer('cobrar', id, datos);
    if (!r) return;
    UI.f.recibe = ''; UI.f.otro = '';
    if (r.res.parcial) { const v = L.vuelto(r.res.pago.monto, r.res.pago.recibe); C.entre = Math.max(1, C.entre - 1); C.medio = ''; pintar(); avisar(`Pagó ${L.soles(r.res.pago.monto)}.${v > 0 ? ` Dale de vuelto ${L.soles(v)}.` : ''} Falta ${L.soles(r.res.falta)}.`, { paso: r.id }); return; }
    delete UI.cobro[id]; UI.fDe = null; UI.f.documento = ''; UI.f.razon = '';
    const p = r.res.venta.pagos.at(-1);
    abrir('cobrado', { v: r.res.venta, quedan: r.res.quedan, vuelto: p.recibe != null ? p.recibe - p.monto : 0 });
  },
  'cobrado-ok'() { const q = UI.dlg.quedan; UI.dlg = null; if (q) pintar(); else ir('caja'); },
  // carta
  agotar(d) { const p = L.producto(A.E, d.prod), no = L.agotado(p); hacerYAvisar(no ? `${p.nombre}: hay otra vez.` : `${p.nombre}: se acabó. Ya no se puede pedir.`, 'editarPlato', d.prod, { quedan: no ? null : 0 }); },
  'dlg-quedan'(d) { const p = L.producto(A.E, d.prod); abrir('quedan', { prod: d.prod }, { nQuedan: p.quedan ?? '' }); },
  'quedan-ok'() { const t = String(UI.f.nQuedan).trim(); if (!/^\d{1,3}$/.test(t)) return avisar('Escribe un número, por ejemplo 8', { error: true }); if (hacer('editarPlato', UI.dlg.prod, { quedan: Number(t) })) cerrar(); },
  'quedan-no'() { if (hacer('editarPlato', UI.dlg.prod, { quedan: null })) cerrar(); },
  opcion: d => hacer('alternarOpcion', d.prod, Number(d.g), d.n),
  'dlg-opciones': d => abrir('opciones', { prod: d.prod, g: Number(d.g) }, { nOpcion: '' }),
  'opcion-ok'() { if (hacer('agregarOpcion', UI.dlg.prod, UI.dlg.g, UI.f.nOpcion)) { UI.f.nOpcion = ''; pintar(); $('#nOpcion')?.focus(); } },
  'opcion-quitar': d => hacer('quitarOpcion', UI.dlg.prod, UI.dlg.g, d.n),
  'dlg-plato': () => abrir('plato', { grupo: 'Carta' }, { pNombre: '', pPrecio: '' }),
  'dlg-editar'(d) { const p = L.producto(A.E, d.prod); abrir('plato', { prod: d.prod }, { pNombre: p.nombre, pPrecio: (p.precio / 100).toFixed(2) }); },
  'plato-ok'() { const x = UI.dlg, datos = { nombre: UI.f.pNombre, precio: L.leerSoles(UI.f.pPrecio) ?? 0 }; if (x.prod ? hacer('editarPlato', x.prod, datos) : hacer('agregarPlato', { ...datos, grupo: x.grupo })) cerrar(); },
  'quitar-plato'() { const r = hacer('quitarPlato', UI.dlg.prod); if (r) { cerrar(); avisar('Plato quitado de la carta.', { paso: r.id }); } },
  // mesas
  'agregar-mesa': () => hacer('agregarMesa'),
  sillas: d => hacer('cambiarSillas', d.m, Number(d.d)),
  'quitar-mesa'(d) { const m = mesaPorId(d.m); hacerYAvisar(`Quitaste la mesa ${m.nombre}.`, 'quitarMesa', d.m); },
  'ver-venta': d => abrir('venta', { v: d.v }),
  // celular del cliente
  carrito: d => elegirOPoner(d.prod, alCarrito),
  carro(d) { const l = UI.carrito[d.i]; l.cant += Number(d.d); UI.carrito = UI.carrito.filter(x => x.cant > 0); pintar(); },
  'enviar-cliente'(d, id) { if (hacer('pedirDesdeCelular', id, UI.carrito)) { UI.carrito = []; pintar(); avisar('Listo. El mozo lo confirma y lo manda a cocina.'); } },
  llamar(d, id) { if (hacer('llamar', id, d.v)) avisar('Avisamos al mozo.'); },
};
document.addEventListener('click', ev => {
  if (ev.target === capa && UI.dlg && !['cobrado', 'mandado'].includes(UI.dlg.tipo)) return cerrar();
  const b = ev.target.closest('button');
  if (!b || b.disabled) return;
  if (b.dataset.ir) return ir(b.dataset.ir);
  const f = Object.hasOwn(ACC, b.dataset.acc || '') && ACC[b.dataset.acc];
  if (!f) return;
  const r = ruta();
  f({ ...b.dataset }, r.includes('-') ? idDe(r) : null);
});
addEventListener('keydown', ev => {
  if (!UI.dlg) return;
  if (ev.key === 'Escape') ACC[{ cobrado: 'cobrado-ok', mandado: 'mandado-ok' }[UI.dlg.tipo] || 'cerrar']();
  if (ev.key === 'Enter' && ev.target.tagName === 'INPUT') dlg.querySelector('.prim:not(:disabled)')?.click();
});
document.addEventListener('input', ev => {
  if (!('f' in ev.target.dataset)) return;
  UI.f[ev.target.id] = ev.target.value;
  UI.escribe = true; pintar(); UI.escribe = false;
});
document.addEventListener('change', ev => {
  const id = ev.target.dataset.renombrar;
  if (id && mesaPorId(id) && ev.target.value !== mesaPorId(id).nombre && !hacer('renombrarMesa', id, ev.target.value)) ev.target.value = mesaPorId(id).nombre;
});

UI.lista = true;
pintar();
setInterval(alLlegar, 30000); // los minutos de espera se mueven solos
