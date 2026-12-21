import * as L from './logica.js';

const CLAVE = 'illak-restaurante-demo-v1';
const $ = sel => document.querySelector(sel);
const vista = $('#vista');

// ---------- estado (se guarda en este navegador; si no se puede, la demo sigue igual) ----------
function cargar() {
  try {
    const t = localStorage.getItem(CLAVE);
    if (t) { const e = JSON.parse(t); if (e?.version === 1) return e; }
  } catch { /* sin almacenamiento: se empieza de cero */ }
  return L.estadoDeEjemplo();
}
let E = cargar();
function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(E)); } catch { /* nada */ } }

// Lo que la pantalla recuerda mientras está abierta (no es del negocio).
const UI = { grupo: 'Menú del día', cobro: {}, dividir: 1 };

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hora = t => new Date(t).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' });
const minutos = t => Math.max(0, Math.round((Date.now() - t) / 60000));
const hace = t => { const m = minutos(t); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const ESTADO = { libre: 'Libre', comiendo: 'Comiendo', cuenta: 'Pide la cuenta' };
const mesaPorId = id => E.mesas.find(m => m.id === id);
const nombrePlato = id => L.producto(id)?.nombre ?? id;

// ---------- avisos con deshacer ----------
let tAviso;
function avisar(texto, { error = false, deshacer = null } = {}) {
  const a = $('#aviso');
  a.className = 'aviso' + (error ? ' error' : '');
  a.innerHTML = `<span>${esc(texto)}</span>${deshacer ? '<button type="button" id="btnDeshacer">DESHACER</button>' : ''}`;
  a.hidden = false;
  if (deshacer) $('#btnDeshacer').onclick = () => { E = deshacer; guardar(); a.hidden = true; pintar(); };
  clearTimeout(tAviso);
  tAviso = setTimeout(() => { a.hidden = true; }, deshacer ? 7000 : 4000);
}
const copia = () => JSON.parse(JSON.stringify(E));

// ---------- diálogo ----------
function abrirDialogo(html, alCerrar) {
  const capa = $('#capa'), d = $('#dialogo');
  d.innerHTML = html;
  capa.hidden = false;
  const cerrar = () => { capa.hidden = true; d.innerHTML = ''; document.removeEventListener('keydown', tecla); alCerrar?.(); };
  const tecla = ev => { if (ev.key === 'Escape') cerrar(); };
  document.addEventListener('keydown', tecla);
  d.querySelectorAll('[data-cerrar]').forEach(b => b.addEventListener('click', cerrar));
  (d.querySelector('[data-cerrar]') || d).focus?.();
  return cerrar;
}

// ---------- piezas ----------
function sillas(n, forma) {
  const out = [], arriba = Math.ceil(n / 2), abajo = n - arriba;
  if (forma === 'redonda') {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 2 * Math.PI - Math.PI / 2;
      out.push(`<i class="silla" style="left:calc(50% + ${Math.cos(a) * 52}px - 10px);top:calc(50% + ${Math.sin(a) * 52}px - 5px);transform:rotate(${a + Math.PI / 2}rad)"></i>`);
    }
    return out.join('');
  }
  const fila = (k, top) => { for (let i = 0; i < k; i++) out.push(`<i class="silla" style="left:calc(${((i + 1) / (k + 1)) * 100}% - 10px);${top ? 'top:-14px' : 'bottom:-14px'}"></i>`); };
  fila(arriba, true); fila(abajo, false);
  return out.join('');
}
const formaDe = m => m.sillas <= 2 ? '' : m.sillas >= 6 ? 'larga' : (Number(m.nombre) % 3 === 0 ? 'redonda' : '');

function lineaHTML(mesa, it) {
  const editable = !it.enviado;
  const notas = it.nota ? it.nota.split(' · ') : [];
  return `<div class="linea${it.enviado ? ' enviada' : ''}">
    <div class="nom">${it.enviado ? `${it.cant} ` : ''}${esc(nombrePlato(it.prod))}</div>
    <div class="sub">${L.soles(L.subtotal(it))}</div>
    ${editable ? `<div class="cant">
        <button type="button" data-acc="menos" data-item="${it.id}" aria-label="Uno menos de ${esc(nombrePlato(it.prod))}">−</button>
        <b>${it.cant}</b>
        <button type="button" data-acc="mas" data-item="${it.id}" aria-label="Uno más de ${esc(nombrePlato(it.prod))}">+</button></div>
      <div class="notas">${L.notasDe(it.prod).map(n => `<button type="button" data-acc="nota" data-item="${it.id}" data-nota="${esc(n)}" aria-pressed="${notas.includes(n)}">${esc(n)}</button>`).join('')}</div>`
      : (it.nota ? `<div class="nota-txt">${esc(it.nota)}</div>` : '')}
  </div>`;
}

// ---------- vistas ----------
function vistaSalon() {
  const c = { libre: 0, comiendo: 0, cuenta: 0 };
  E.mesas.forEach(m => c[L.estadoDe(m)]++);
  const enMesas = E.mesas.reduce((s, m) => s + L.totalDe(m.items), 0);
  return `<div class="cab">
      <div><h1>El salón ahora</h1><p class="suave">Toca una mesa para tomar o ver su pedido.</p></div>
      <div class="der"><button type="button" data-ir="editar">Editar mi salón</button></div>
    </div>
    <div class="cuentas" style="margin-bottom:16px">
      <span class="ch"><i class="pto comiendo"></i>${c.comiendo} comiendo</span>
      <span class="ch"><i class="pto cuenta"></i>${c.cuenta} piden la cuenta</span>
      <span class="ch"><i class="pto libre"></i>${c.libre} libres</span>
      <span class="ch">En mesas: ${L.soles(enMesas)}</span>
    </div>
    <div class="piso">${E.mesas.map(m => {
      const est = L.estadoDe(m);
      return `<button type="button" class="mesa ${est}" data-ir="mesa-${m.id}" aria-label="Mesa ${esc(m.nombre)}, ${ESTADO[est]}">
        <span class="tabla ${formaDe(m)}">${sillas(m.sillas, formaDe(m))}${esc(m.nombre)}</span>
        <span class="est ${est}">${ESTADO[est]}${m.abiertaEn ? ` · ${hace(m.abiertaEn)}` : ''}</span>
        <span class="${m.items.length ? 'monto' : 'suave chico'}">${m.items.length ? L.soles(L.totalDe(m.items)) : `${m.sillas} sillas`}</span>
      </button>`;
    }).join('')}</div>
    <p class="marca-demo">Demo: el restaurante, la carta y las cuentas son de ejemplo. Lo que hagas se guarda solo en este navegador.</p>`;
}

function vistaMesa(m) {
  const est = L.estadoDe(m);
  const enviados = m.items.filter(i => i.enviado), nuevos = L.nuevosDe(m);
  const grupos = [...new Set(L.CARTA.map(p => p.grupo))];
  return `<div class="cab">
      <button type="button" class="volver" data-ir="salon">← Salón</button>
      <div><h1>Mesa ${esc(m.nombre)}</h1>
        <p class="suave">${m.abiertaEn ? `Desde las ${hora(m.abiertaEn)} · ` : ''}<span class="est ${est}">${ESTADO[est]}${m.abiertaEn ? ` · ${hace(m.abiertaEn)}` : ''}</span></p></div>
      ${m.abiertaEn ? `<div class="der paso" aria-label="Personas en la mesa">
        <button type="button" data-acc="personas" data-d="-1" aria-label="Una persona menos">−</button>
        <b>${m.personas} ${m.personas === 1 ? 'persona' : 'personas'}</b>
        <button type="button" data-acc="personas" data-d="1" aria-label="Una persona más">+</button></div>` : ''}
    </div>
    <div class="pedido">
      <section class="panel" aria-label="Carta">
        <div class="pestanas">${grupos.map(g => `<button type="button" data-acc="grupo" data-g="${esc(g)}" aria-pressed="${UI.grupo === g}">${esc(g)}</button>`).join('')}</div>
        <div class="platos">${L.CARTA.filter(p => p.grupo === UI.grupo).map(p => `<button type="button" class="plato" data-acc="agregar" data-prod="${p.id}">
          <b>${esc(p.nombre)}</b>${p.nota ? `<small>${esc(p.nota)}</small>` : ''}<span>${L.soles(p.precio)}</span></button>`).join('')}</div>
      </section>
      <section class="panel" id="elPedido" aria-label="Pedido de la mesa">
        <h2>Pedido de la mesa ${esc(m.nombre)}</h2>
        ${!m.items.length ? '<p class="suave" style="margin-top:10px">Mesa libre. Toca un plato de la carta para empezar el pedido.</p>' : ''}
        ${enviados.length ? `<span class="sello">YA EN COCINA</span>${enviados.map(it => lineaHTML(m, it)).join('')}` : ''}
        ${nuevos.length ? `<span class="sello nuevo">NUEVO, TODAVÍA NO SALE</span>${nuevos.map(it => lineaHTML(m, it)).join('')}` : ''}
        ${m.items.length ? `<div class="total"><span>Total de la mesa</span><b>${L.soles(L.totalDe(m.items))}</b></div>
        <div class="acciones">
          <button type="button" class="prim" data-acc="cocina" ${nuevos.length ? '' : 'disabled'}>${nuevos.length ? `Mandar a cocina · ${nuevos.reduce((s, i) => s + i.cant, 0)} nuevos` : 'Todo está en cocina'}</button>
          ${est === 'cuenta' ? `<button type="button" data-ir="caja-${m.id}">Cobrar en caja</button>`
            : `<button type="button" data-acc="cuenta" ${nuevos.length ? 'disabled title="Primero manda lo nuevo a cocina"' : ''}>Pide la cuenta</button>`}
        </div>` : ''}
      </section>
    </div>
    ${m.items.length ? `<div class="barra-pedido"><span><b>${L.soles(L.totalDe(m.items))}</b><br><span class="chico">${nuevos.length ? `${nuevos.reduce((s, i) => s + i.cant, 0)} sin mandar` : 'Todo en cocina'}</span></span>
      ${nuevos.length ? '<button type="button" class="prim" data-acc="cocina">Mandar a cocina</button>' : '<button type="button" data-acc="ver-pedido">Ver el pedido</button>'}</div>` : ''}`;
}

function comandaHTML(c, conBoton) {
  const m = minutos(c.hora);
  const nivel = m < 10 ? 'ok' : m < 20 ? 'medio' : 'tarde';
  return `<article class="ticket">
    <h3>COMANDA</h3>
    <p class="cen"><b style="font-size:22px">MESA ${esc(c.mesa)}</b></p>
    <p class="cen">${hora(c.hora)} · N.º ${c.numero}</p>
    <hr>
    ${c.items.map(it => `<p class="it">${it.cant} ${esc(nombrePlato(it.prod).toUpperCase())}</p>${it.nota ? `<p class="ob">** ${esc(it.nota.toUpperCase())} **</p>` : ''}`).join('')}
    <hr>
    ${conBoton ? `<p class="cen"><span class="espera ${nivel}">Esperando ${hace(c.hora)}</span></p>
    <button type="button" class="prim" data-acc="listo" data-c="${c.id}">Ya salió</button>` : ''}
  </article>`;
}

function vistaCocina() {
  const pend = E.comandas.filter(c => !c.listo).sort((a, b) => a.hora - b.hora);
  const salieron = E.comandas.length - pend.length;
  return `<div class="cab"><div><h1>Cocina</h1><p class="suave">Lo más antiguo primero. Cada comanda trae solo lo nuevo de la mesa.</p></div></div>
    ${pend.length ? `<div class="comandas">${pend.map(c => comandaHTML(c, true)).join('')}</div>`
      : '<p class="vacio">Cocina al día: no hay platos por sacar.</p>'}
    <p class="marca-demo">${salieron} comandas ya salieron hoy. En el local, la comanda sale impresa en la ticketera de la cocina o se ve en esta pantalla.</p>`;
}

function vistaCaja(mesaId) {
  const conPedido = E.mesas.filter(m => m.items.length)
    .sort((a, b) => (L.estadoDe(b) === 'cuenta') - (L.estadoDe(a) === 'cuenta') || (a.abiertaEn - b.abiertaEn));
  const m = mesaId ? mesaPorId(mesaId) : null;
  const angosto = matchMedia('(max-width:900px)').matches;
  const lista = `<section aria-label="Mesas por cobrar">
      <h2 style="margin-bottom:10px">Mesas con pedido</h2>
      ${conPedido.length ? `<div class="lista-mesas">${conPedido.map(x => {
        const est = L.estadoDe(x);
        return `<button type="button" class="fila-mesa" data-ir="caja-${x.id}" aria-current="${x === m}">
          <span><b>Mesa ${esc(x.nombre)}</b><br><span class="est ${est}">${ESTADO[est]} · ${hace(x.abiertaEn)}</span></span>
          <b>${L.soles(L.totalDe(x.items))}</b></button>`;
      }).join('')}</div>` : '<p class="vacio">No hay mesas con pedido.</p>'}
    </section>`;
  const panel = m && m.items.length ? panelCobro(m) : (m ? '<p class="vacio">Esa mesa ya no tiene pedido.</p>' : '<p class="vacio">Elige una mesa para cobrarla.</p>');
  return `<div class="cab">${m && angosto ? '<button type="button" class="volver" data-ir="caja">← Mesas</button>' : ''}
      <div><h1>${m ? `Caja · Mesa ${esc(m.nombre)}` : 'Caja'}</h1><p class="suave">Caja abierta · cobrado hoy ${L.soles(L.resumenDelDia(E).total)}</p></div></div>
    <div class="caja">${m && angosto ? '' : lista}${m || !angosto ? `<section class="panel">${panel}</section>` : ''}</div>`;
}

function panelCobro(m) {
  const C = UI.cobro[m.id] ??= { medio: '', recibe: '', comprobante: 'boleta', documento: '', razonSocial: '' };
  const total = L.totalDe(m.items);
  const recibe = L.leerSoles(C.recibe);
  const datos = { ...C, recibe };
  const falta = L.faltaParaCobrar(m, datos);
  const v = L.vuelto(total, recibe);
  return `<h2>Mesa ${esc(m.nombre)} · ${m.personas} ${m.personas === 1 ? 'persona' : 'personas'}</h2>
    <div style="margin-top:8px">${m.items.map(it => `<div class="linea"><div class="nom">${it.cant} ${esc(nombrePlato(it.prod))}${it.enviado ? '' : ' <span class="est comiendo">no salió a cocina</span>'}</div><div class="sub">${L.soles(L.subtotal(it))}</div></div>`).join('')}</div>
    <div class="total"><span>Total</span><b>${L.soles(total)}</b></div>
    <div class="acciones"><button type="button" data-acc="precuenta">Imprimir precuenta</button></div>

    <div class="secc"><h3>Dividir la cuenta</h3>
      <div class="paso"><button type="button" data-acc="dividir" data-d="-1" aria-label="Entre menos">−</button>
      <b>Entre ${UI.dividir}</b><button type="button" data-acc="dividir" data-d="1" aria-label="Entre más">+</button></div>
      ${UI.dividir > 1 ? `<div class="partes">${L.partes(total, UI.dividir).map((p, i) => `<span>Parte ${i + 1}: ${L.soles(p)}</span>`).join('')}</div>` : ''}
    </div>

    <div class="secc"><h3>Cómo paga</h3>
      <div class="opciones medios">${L.MEDIOS.map(x => `<button type="button" data-acc="medio" data-v="${x}" aria-pressed="${C.medio === x}">${x}</button>`).join('')}</div>
      ${C.medio === 'EFECTIVO' ? `<label class="campo"><span>¿Con cuánto paga?</span>
        <input id="recibe" inputmode="decimal" autocomplete="off" value="${esc(C.recibe)}" placeholder="Ej. 100"></label>
        <div class="rapidos" style="margin-top:8px">${L.montosRapidos(total).map(x => `<button type="button" data-acc="rapido" data-v="${x}">${x === total ? 'Exacto' : L.soles(x)}</button>`).join('')}</div>
        <div class="vuelto ${v != null && v < 0 ? 'falta' : ''}" id="vueltoCaja"><span>${v != null && v < 0 ? 'Falta' : 'Vuelto'}</span><b>${v == null ? '—' : L.soles(Math.abs(v))}</b></div>` : ''}
    </div>

    <div class="secc"><h3>Comprobante</h3>
      <div class="opciones">${L.COMPROBANTES.map(x => `<button type="button" data-acc="comp" data-v="${x.id}" aria-pressed="${C.comprobante === x.id}">${x.nombre}</button>`).join('')}</div>
      ${C.comprobante !== 'nota' ? `<label class="campo"><span>${C.comprobante === 'factura' ? 'RUC del cliente' : 'DNI del cliente (si lo pide)'}</span>
        <input id="documento" inputmode="numeric" autocomplete="off" value="${esc(C.documento)}" maxlength="11"></label>` : ''}
      ${C.comprobante === 'factura' ? `<label class="campo"><span>Razón social</span><input id="razon" autocomplete="off" value="${esc(C.razonSocial)}"></label>` : ''}
    </div>
    <p class="falta-msg" id="faltaMsg">${C.medio || C.recibe ? esc(falta) : ''}</p>
    <div class="acciones"><button type="button" class="prim" data-acc="cobrar" id="btnCobrar" ${falta ? 'disabled' : ''}>Cobrar y liberar la mesa</button></div>`;
}

function vistaDia() {
  const r = L.resumenDelDia(E);
  const maxMedio = Math.max(1, ...r.porMedio.map(x => x.total));
  const maxPlato = Math.max(1, ...r.masPedidos.map(x => x.cant));
  const ventas = [...E.ventas].sort((a, b) => b.hora - a.hora);
  return `<div class="cab"><div><h1>El día</h1><p class="suave">Lo cobrado hoy en caja.</p></div>
      <div class="der"><button type="button" class="peligro" data-acc="reiniciar">Volver a empezar la demo</button></div></div>
    <p class="suave">Vendido hoy</p><p class="grande">${L.soles(r.total)}</p>
    <div class="cifras">
      <div><b>${r.cuentas}</b><span>cuentas cobradas</span></div>
      <div><b>${L.soles(r.promedio)}</b><span>por cuenta, en promedio</span></div>
      <div><b>${L.soles(r.enMesas)}</b><span>en mesas, todavía sin cobrar</span></div>
    </div>
    <div class="dos">
      <section class="panel"><h2>Cómo pagaron</h2>${r.porMedio.map(x => `<div class="barra-f"><div class="et"><span>${x.medio}</span><span>${L.soles(x.total)}</span></div><div class="pista"><i style="width:${(x.total / maxMedio) * 100}%"></i></div></div>`).join('')}</section>
      <section class="panel"><h2>Lo más pedido</h2>${r.masPedidos.length ? r.masPedidos.map(x => `<div class="barra-f"><div class="et"><span>${esc(nombrePlato(x.prod))}</span><span>${x.cant}</span></div><div class="pista"><i style="width:${(x.cant / maxPlato) * 100}%"></i></div></div>`).join('') : '<p class="suave">Todavía nada.</p>'}</section>
    </div>
    <section class="panel secc"><h2 style="margin-bottom:8px">Cuentas cobradas</h2>
      <div class="scroll"><table class="ventas"><thead><tr><th>Hora</th><th>Mesa</th><th>Comprobante</th><th>Pagó con</th><th class="n">Total</th></tr></thead>
      <tbody>${ventas.map(v => `<tr><td>${hora(v.hora)}</td><td>${esc(v.mesa)}</td><td><button type="button" class="volver" style="min-height:36px;padding:0" data-acc="ver-venta" data-v="${v.id}">${esc(v.numero)}</button></td><td>${v.medio}</td><td class="n">${L.soles(v.total)}</td></tr>`).join('')}</tbody></table></div>
    </section>`;
}

function vistaEditar() {
  return `<div class="cab"><button type="button" class="volver" data-ir="salon">← Salón</button>
      <div><h1>Editar mi salón</h1><p class="suave">Se hace una vez. Una mesa con pedido no se puede quitar.</p></div>
      <div class="der"><button type="button" data-acc="agregar-mesa">Agregar mesa</button><button type="button" class="prim" data-ir="salon">Listo</button></div></div>
    <section class="panel editar">${E.mesas.map(m => `<div class="fila">
      <label>Mesa <input data-renombrar="${m.id}" value="${esc(m.nombre)}" aria-label="Nombre de la mesa ${esc(m.nombre)}"></label>
      <div class="paso"><button type="button" data-acc="sillas" data-m="${m.id}" data-d="-1" aria-label="Una silla menos">−</button><b>${m.sillas} sillas</b><button type="button" data-acc="sillas" data-m="${m.id}" data-d="1" aria-label="Una silla más">+</button></div>
      <button type="button" class="peligro" data-acc="quitar-mesa" data-m="${m.id}">Quitar</button></div>`).join('')}</section>`;
}

// ---------- comprobantes (simulados) ----------
function comprobanteHTML(v) {
  const c = L.COMPROBANTES.find(x => x.id === v.comprobante);
  return `<article class="ticket">
    <h3>LA SAZÓN</h3><p class="cen">Restaurante de ejemplo</p><hr>
    <p class="cen"><b>${c.id === 'nota' ? 'NOTA DE VENTA' : c.id === 'factura' ? 'FACTURA ELECTRÓNICA' : 'BOLETA DE VENTA ELECTRÓNICA'}</b></p>
    <p class="cen">${esc(v.numero)}</p><p class="cen">${new Date(v.hora).toLocaleDateString('es-PE')} ${hora(v.hora)} · Mesa ${esc(v.mesa)}</p>
    ${v.cliente ? `<p class="cen">Cliente: ${esc(v.cliente)}</p>` : ''}<hr>
    ${v.items.map(it => `<div class="fila"><span>${it.cant} ${esc(nombrePlato(it.prod))}</span><span>${(L.subtotal(it) / 100).toFixed(2)}</span></div>`).join('')}
    <hr><div class="fila tot"><span>TOTAL</span><span>${L.soles(v.total)}</span></div>
    <div class="fila"><span>${v.medio}</span><span>${v.recibe != null ? L.soles(v.recibe) : ''}</span></div>
    ${v.recibe != null ? `<div class="fila"><span>VUELTO</span><span>${L.soles(v.recibe - v.total)}</span></div>` : ''}
    <hr><p class="cen">Comprobante de demo: no se envía a SUNAT</p>
  </article>`;
}

function precuentaHTML(m) {
  return `<article class="ticket">
    <h3>LA SAZÓN</h3><hr><p class="cen"><b>PRECUENTA · MESA ${esc(m.nombre)}</b></p>
    <p class="cen">${hora(Date.now())} · ${m.personas} personas</p><hr>
    ${m.items.map(it => `<div class="fila"><span>${it.cant} ${esc(nombrePlato(it.prod))}</span><span>${(L.subtotal(it) / 100).toFixed(2)}</span></div>`).join('')}
    <hr><div class="fila tot"><span>TOTAL</span><span>${L.soles(L.totalDe(m.items))}</span></div><hr>
    <p class="cen">¿Boleta o factura? Díganos su DNI o RUC</p><p class="cen">No es comprobante de pago</p>
  </article>`;
}

// ---------- pintar según el #nombre de la dirección ----------
function ruta() { return (location.hash || '#salon').slice(1); }
function ir(nombre) { if (ruta() === nombre) pintar(); else location.hash = nombre; }

function pintar() {
  const r = ruta();
  let html, sec = r.split('-')[0];
  if (r.startsWith('mesa-') && mesaPorId(r.slice(5))) html = vistaMesa(mesaPorId(r.slice(5)));
  else if (r === 'cocina') html = vistaCocina();
  else if (r === 'caja' || r.startsWith('caja-')) html = vistaCaja(r.startsWith('caja-') ? r.slice(5) : null);
  else if (r === 'dia') html = vistaDia();
  else if (r === 'editar') { html = vistaEditar(); sec = 'salon'; }
  else { html = vistaSalon(); sec = 'salon'; }
  if (sec === 'mesa') sec = 'salon';
  const foco = document.activeElement?.id;
  const sel = foco && document.activeElement.selectionStart;
  vista.innerHTML = html;
  if (foco && document.getElementById(foco)) {
    const el = document.getElementById(foco); el.focus();
    if (sel != null && el.setSelectionRange) el.setSelectionRange(sel, sel);
  }
  document.querySelectorAll('.menu a').forEach(a => { if (a.dataset.sec === sec) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  const nc = E.comandas.filter(c => !c.listo).length, nk = E.mesas.filter(m => L.estadoDe(m) === 'cuenta').length;
  const g1 = $('#nCocina'), g2 = $('#nCaja');
  g1.textContent = nc; g1.hidden = !nc; g2.textContent = nk; g2.hidden = !nk;
}

let rutaAnterior = ruta();
addEventListener('hashchange', () => { if (ruta() !== rutaAnterior) { rutaAnterior = ruta(); UI.dividir = 1; scrollTo(0, 0); } pintar(); vista.focus({ preventScroll: true }); });

// ---------- acciones ----------
function hacer(fn) {
  try { fn(); guardar(); } catch (err) { avisar(err.message, { error: true }); }
  pintar();
}

vista.addEventListener('click', ev => {
  const b = ev.target.closest('button');
  if (!b) return;
  if (b.dataset.ir) return ir(b.dataset.ir);
  const r = ruta(), mesaId = r.startsWith('mesa-') ? r.slice(5) : r.startsWith('caja-') ? r.slice(5) : null;
  const m = mesaId && mesaPorId(mesaId);
  switch (b.dataset.acc) {
    case 'ver-pedido': return $('#elPedido')?.scrollIntoView({ behavior: 'smooth' });
    case 'grupo': UI.grupo = b.dataset.g; return pintar();
    case 'agregar': return hacer(() => L.agregar(E, mesaId, b.dataset.prod));
    case 'mas': return hacer(() => L.cambiarCantidad(E, mesaId, b.dataset.item, 1));
    case 'menos': return hacer(() => L.cambiarCantidad(E, mesaId, b.dataset.item, -1));
    case 'nota': return hacer(() => L.alternarNota(E, mesaId, b.dataset.item, b.dataset.nota));
    case 'personas': return hacer(() => L.cambiarPersonas(E, mesaId, Number(b.dataset.d)));
    case 'cocina': {
      let c; hacer(() => { c = L.mandarACocina(E, mesaId); });
      if (c) abrirDialogo(`<h2 id="dlgTitulo" style="margin-bottom:12px">Salió a cocina</h2>${comandaHTML(c, false)}
        <div class="acciones"><button type="button" class="prim" data-cerrar>Listo</button></div>`);
      return;
    }
    case 'cuenta': return hacer(() => { L.pedirCuenta(E, mesaId); avisar(`Mesa ${m.nombre} pide la cuenta: ya aparece en Caja.`); });
    case 'listo': {
      const antes = copia();
      const c = E.comandas.find(x => x.id === b.dataset.c);
      return hacer(() => { L.marcarListo(E, b.dataset.c); avisar(`Salió la comanda de la mesa ${c?.mesa}.`, { deshacer: antes }); });
    }
    case 'precuenta': return abrirDialogo(`<h2 id="dlgTitulo" style="margin-bottom:12px">Precuenta</h2>${precuentaHTML(m)}
      <div class="acciones"><button type="button" class="prim" data-cerrar>Listo</button></div>`);
    case 'dividir': UI.dividir = Math.min(20, Math.max(1, UI.dividir + Number(b.dataset.d))); return pintar();
    case 'medio': UI.cobro[mesaId].medio = b.dataset.v; pintar(); if (b.dataset.v === 'EFECTIVO') $('#recibe')?.focus(); return;
    case 'rapido': UI.cobro[mesaId].recibe = (Number(b.dataset.v) / 100).toFixed(2); return pintar();
    case 'comp': UI.cobro[mesaId].comprobante = b.dataset.v; return pintar();
    case 'cobrar': {
      const C = UI.cobro[mesaId];
      let v;
      hacer(() => { v = L.cobrar(E, mesaId, { ...C, recibe: L.leerSoles(C.recibe) }); });
      if (v) {
        delete UI.cobro[mesaId]; UI.dividir = 1;
        abrirDialogo(`<h2 id="dlgTitulo" style="margin-bottom:12px">Cobrado · mesa ${esc(v.mesa)} libre</h2>${comprobanteHTML(v)}
          <div class="acciones"><button type="button" class="prim" data-cerrar>Listo</button></div>`, () => ir('caja'));
      }
      return;
    }
    case 'ver-venta': {
      const v = E.ventas.find(x => x.id === b.dataset.v);
      return v && abrirDialogo(`<h2 id="dlgTitulo" style="margin-bottom:12px">${esc(v.numero)}</h2>${comprobanteHTML(v)}<div class="acciones"><button type="button" class="prim" data-cerrar>Cerrar</button></div>`);
    }
    case 'reiniciar': {
      const antes = copia();
      E = L.estadoDeEjemplo(); guardar(); UI.cobro = {};
      avisar('La demo volvió a empezar.', { deshacer: antes });
      return ir('salon');
    }
    case 'agregar-mesa': return hacer(() => L.agregarMesa(E));
    case 'sillas': return hacer(() => L.cambiarSillas(E, b.dataset.m, Number(b.dataset.d)));
    case 'quitar-mesa': {
      const antes = copia(), mm = mesaPorId(b.dataset.m);
      return hacer(() => { L.quitarMesa(E, b.dataset.m); avisar(`Quitaste la mesa ${mm.nombre}.`, { deshacer: antes }); });
    }
  }
});

// Casillas: se escribe sin repintar todo (si no, el teclado del celular se cierra).
vista.addEventListener('input', ev => {
  const t = ev.target, mesaId = ruta().slice(5), C = UI.cobro[mesaId];
  if (!C) return;
  if (t.id === 'recibe') C.recibe = t.value;
  else if (t.id === 'documento') C.documento = t.value.replace(/\D/g, '');
  else if (t.id === 'razon') C.razonSocial = t.value;
  else return;
  const m = mesaPorId(mesaId), total = L.totalDe(m.items), recibe = L.leerSoles(C.recibe);
  const falta = L.faltaParaCobrar(m, { ...C, recibe });
  $('#faltaMsg').textContent = falta;
  $('#btnCobrar').disabled = !!falta;
  const vb = $('#vueltoCaja');
  if (vb) {
    const v = L.vuelto(total, recibe);
    vb.className = 'vuelto' + (v != null && v < 0 ? ' falta' : '');
    vb.innerHTML = `<span>${v != null && v < 0 ? 'Falta' : 'Vuelto'}</span><b>${v == null ? '—' : L.soles(Math.abs(v))}</b>`;
  }
});

vista.addEventListener('change', ev => {
  const id = ev.target.dataset.renombrar;
  if (!id) return;
  const m = mesaPorId(id), antes = m.nombre;
  try { L.renombrarMesa(E, id, ev.target.value); guardar(); }
  catch (err) { ev.target.value = antes; avisar(err.message, { error: true }); }
});

pintar();
// Los minutos de espera se mueven solos.
setInterval(() => { if (!document.activeElement || !['INPUT'].includes(document.activeElement.tagName)) pintar(); }, 30000);
