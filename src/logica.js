// Reglas del restaurante de la demo. Sin pantalla: se prueban con `npm test`.
// Toda la plata se lleva en CÉNTIMOS (enteros) para que nunca falte ni sobre un sol.
//
// El estado NO se guarda: se guardan los PASOS («agregar lomo a la mesa 2») y el estado se
// vuelve a armar repitiéndolos en orden. Así la tablet y la caja pueden trabajar a la vez sin
// que una borre lo de la otra, y DESHACER quita un solo paso.

export const NOTAS = ['Sin cebolla', 'Poco ají', 'Sin sal', 'Bien cocido'];
export const NOTAS_BEBIDA = ['Helada', 'Al tiempo', 'Sin hielo'];
export const MEDIOS = ['EFECTIVO', 'YAPE', 'TARJETA'];
export const MOTIVOS = ['Se anotó mal', 'El cliente cambió de idea', 'Se demoró mucho', 'Salió mal', 'Se acabó'];
export const GRUPOS = ['Menú del día', 'Carta', 'Bebidas'];
export const COMPROBANTES = [
  { id: 'boleta', nombre: 'Boleta', serie: 'B001' },
  { id: 'factura', nombre: 'Factura', serie: 'F001' },
  { id: 'nota', nombre: 'Nota de venta', serie: 'NV01' },
];

const lista = nombres => nombres.map(nombre => ({ nombre, agotado: false }));
export function cartaInicial() {
  const p = (id, grupo, nombre, precio, mas = {}) => ({ id, grupo, nombre, precio, detalle: '', quedan: null, opciones: [], ...mas });
  const segundos = ['Ají de gallina', 'Pescado frito', 'Tallarín verde', 'Lentejas con seco'];
  return [
    p('menu', 'Menú del día', 'Menú', 1200, { detalle: 'Entrada, segundo y refresco', opciones: [
      { nombre: 'Entrada', de: lista(['Sopa de casa', 'Ensalada']) }, { nombre: 'Segundo', de: lista(segundos) }] }),
    p('menu-ejec', 'Menú del día', 'Menú ejecutivo', 1800, { detalle: 'Entrada, segundo, postre y refresco', opciones: [
      { nombre: 'Entrada', de: lista(['Papa a la huancaína', 'Causa', 'Sopa de casa']) }, { nombre: 'Segundo', de: lista(['Lomo saltado', 'Chicharrón de pescado', 'Ají de gallina']) }] }),
    p('ceviche', 'Carta', 'Ceviche de pescado', 3200, { quedan: 4 }),
    p('lomo', 'Carta', 'Lomo saltado', 3000),
    p('aji', 'Carta', 'Ají de gallina', 2400),
    p('chicharron', 'Carta', 'Chicharrón de pescado', 2800),
    p('arroz-mariscos', 'Carta', 'Arroz con mariscos', 3400, { quedan: 0 }),
    p('tallarin', 'Carta', 'Tallarín saltado', 2600),
    p('inca', 'Bebidas', 'Inca Kola 500 ml', 500),
    p('coca', 'Bebidas', 'Coca-Cola 500 ml', 500),
    p('chicha', 'Bebidas', 'Chicha morada (jarra)', 1050),
    p('limonada', 'Bebidas', 'Limonada (jarra)', 1200),
    p('agua', 'Bebidas', 'Agua sin gas', 300),
  ];
}

// ---------- plata ----------
export function soles(centimos) {
  const s = (Math.abs(centimos) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (centimos < 0 ? '−' : '') + 'S/ ' + s;
}
// «12», «12.5», «12,50» → céntimos. Lo que no es un número da null (vacío no es cero).
export function leerSoles(texto) {
  const t = String(texto ?? '').trim().replace(/\s/g, '').replace(/^S\/\.?/i, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}
const sumar = (xs, f) => xs.reduce((s, x) => s + f(x), 0);
export const subtotal = it => it.precio * it.cant;
export const totalDe = items => sumar(items, subtotal);
export const pagadoDe = m => sumar(m.pagos, p => p.monto);
export const faltaPagar = m => totalDe(m.items) - pagadoDe(m);
export const vuelto = (total, recibe) => recibe == null ? null : recibe - total;

// Billetes que más se usan para pagar ese total: el exacto y los siguientes redondos.
export function montosRapidos(total) {
  const res = new Set([total]);
  for (const b of [1000, 2000, 5000, 10000, 20000]) {
    const m = Math.ceil(total / b) * b;
    if (m > total) res.add(m);
    if (res.size >= 4) break;
  }
  return [...res].sort((a, b) => a - b);
}
// Partes iguales sin perder céntimos: las primeras llevan el céntimo que sobra.
export function partes(total, n) {
  const k = Math.max(1, Math.floor(n)), base = Math.floor(total / k), sobra = total - base * k;
  return Array.from({ length: k }, (_, i) => base + (i < sobra ? 1 : 0));
}
export const esRuc = t => /^(10|15|17|20)\d{9}$/.test(String(t ?? '').trim());
export const esDni = t => /^\d{8}$/.test(String(t ?? '').trim());

// ---------- el paso que se está aplicando (de él salen los códigos y la hora) ----------
let paso = null, suelto = 0;
const nuevoId = p => paso ? `${p}-${paso.id}-${paso.n++}` : `${p}-x-${suelto++}`;
const ya = () => paso ? paso.hora : Date.now();

// ---------- estado ----------
const mesaNueva = (id, nombre, sillas, mas = {}) => ({ id, nombre, sillas, tipo: '', personas: 0, abiertaEn: null,
  pideCuenta: false, cuenta: null, items: [], pagos: [], porConfirmar: [], llama: null, ...mas });

export function estadoVacio() {
  return {
    mesas: Array.from({ length: 12 }, (_, i) => mesaNueva(`m${i + 1}`, String(i + 1), [2, 4, 4, 6][i % 4])),
    carta: cartaInicial(), comandas: [], papeles: [], ventas: [], anulados: [],
    numeros: { boleta: 0, factura: 0, nota: 0, comanda: 0, llevar: 0, delivery: 0 },
  };
}
export const producto = (e, id) => e.carta.find(p => p.id === id);
export const mesasDelSalon = e => e.mesas.filter(m => !m.tipo);
export const pedidosFuera = e => e.mesas.filter(m => m.tipo);
export const tituloDe = m => m.tipo ? m.nombre : `Mesa ${m.nombre}`;
export const estadoDe = m => !m.items.length ? 'libre' : m.pideCuenta ? 'cuenta' : 'comiendo';
export const nuevosDe = m => m.items.filter(it => !it.enviado);
export const notaDe = it => [it.nota, it.libre].filter(Boolean).join(' · ');
export const notasPara = it => it.bebida ? NOTAS_BEBIDA : NOTAS;
export const agotado = p => p.quedan === 0;
export const comandasDe = (e, mesaId) => e.comandas.filter(c => c.mesaId === mesaId);
export const porLlevar = e => e.comandas.filter(c => c.listo && !c.entregado);

function mesaDe(e, id) {
  const m = e.mesas.find(x => x.id === id);
  if (!m) throw new Error('Ese pedido ya no está abierto');
  return m;
}
function platoDe(e, id) {
  const p = producto(e, id);
  if (!p) throw new Error('Ese plato ya no está en la carta');
  return p;
}
function tomar(p, cant) { // descuenta de lo que queda, si se lleva la cuenta
  if (p.quedan == null) return;
  if (p.quedan < cant) throw new Error(p.quedan ? `Solo ${p.quedan === 1 ? 'queda' : 'quedan'} ${p.quedan} de ${p.nombre}` : `Se acabó ${p.nombre}`);
  p.quedan -= cant;
}
function devolver(e, prod, cant) { const p = producto(e, prod); if (p && p.quedan != null) p.quedan += cant; }
function liberar(e, m) {
  if (m.tipo) { e.mesas = e.mesas.filter(x => x !== m); return; }
  Object.assign(m, { personas: 0, abiertaEn: null, pideCuenta: false, cuenta: null, items: [], pagos: [], porConfirmar: [], llama: null });
}
function revisarEleccion(p, eleccion) {
  if (eleccion.length !== p.opciones.length) throw new Error(`Falta elegir: ${p.opciones[eleccion.length]?.nombre ?? p.nombre}`);
  p.opciones.forEach((o, i) => {
    const x = o.de.find(y => y.nombre === eleccion[i]);
    if (!x) throw new Error(`Falta elegir: ${o.nombre}`);
    if (x.agotado) throw new Error(`Se acabó ${x.nombre}`);
  });
}
const papel = (e, tipo, m, datos) => e.papeles.push({ id: nuevoId('p'), tipo, hora: ya(), mesaId: m.id, titulo: tituloDe(m), llevado: false, ...datos });

// ---------- tablet: el pedido ----------
export function nuevoPedido(e, tipo, { cliente = '', telefono = '', direccion = '' } = {}) {
  const nombre = String(cliente).trim(), dir = String(direccion).trim();
  if (!['llevar', 'delivery'].includes(tipo)) throw new Error('Elige para llevar o delivery');
  if (!nombre) throw new Error('Escribe el nombre del cliente');
  if (tipo === 'delivery' && !dir) throw new Error('El delivery necesita la dirección');
  const n = ++e.numeros[tipo];
  const m = mesaNueva(nuevoId('f'), `${tipo === 'llevar' ? 'Para llevar' : 'Delivery'} ${n} · ${nombre}`, 0,
    { tipo, abiertaEn: ya(), telefono: String(telefono).trim(), direccion: dir });
  e.mesas.push(m);
  return m;
}
export function quitarPedido(e, mesaId) {
  const m = mesaDe(e, mesaId);
  if (!m.tipo || m.items.length) throw new Error('Ese pedido ya tiene platos');
  liberar(e, m);
}
export function agregar(e, mesaId, prod, eleccion = [], cant = 1) {
  const m = mesaDe(e, mesaId), p = platoDe(e, prod);
  revisarEleccion(p, eleccion);
  tomar(p, cant);
  if (!m.abiertaEn) { m.abiertaEn = ya(); m.personas ||= Math.min(2, m.sillas); }
  m.pideCuenta = false;
  const igual = m.items.find(it => !it.enviado && it.prod === prod && it.precio === p.precio && !notaDe(it) && it.eleccion.join() === eleccion.join());
  if (igual) igual.cant += cant;
  // El precio y el nombre quedan escritos: cambiar la carta no cambia lo ya pedido.
  else m.items.push({ id: nuevoId('i'), prod, nombre: p.nombre, precio: p.precio, bebida: p.grupo === 'Bebidas', eleccion: [...eleccion], cant, nota: '', libre: '', enviado: false });
}
function porMandar(e, mesaId, itemId) {
  const m = mesaDe(e, mesaId), it = m.items.find(x => x.id === itemId);
  if (!it) throw new Error('Ese plato ya no está en el pedido');
  if (it.enviado) throw new Error('Ya salió a cocina: lo quita la caja');
  return [m, it];
}
export function cambiarCantidad(e, mesaId, itemId, delta) {
  const [m, it] = porMandar(e, mesaId, itemId);
  if (delta > 0) { const p = producto(e, it.prod); if (p) tomar(p, delta); } else devolver(e, it.prod, Math.min(-delta, it.cant));
  it.cant += delta;
  if (it.cant <= 0) m.items = m.items.filter(x => x !== it);
  if (!m.items.length && !m.tipo) liberarSinPerderCliente(e, m);
}
function liberarSinPerderCliente(e, m) { const { porConfirmar, llama } = m; liberar(e, m); m.porConfirmar = porConfirmar; m.llama = llama; }
export function alternarNota(e, mesaId, itemId, nota) {
  const [, it] = porMandar(e, mesaId, itemId);
  const notas = it.nota ? it.nota.split(' · ') : [];
  it.nota = (notas.includes(nota) ? notas.filter(n => n !== nota) : [...notas, nota]).join(' · ');
}
export function escribirNota(e, mesaId, itemId, texto) {
  const [, it] = porMandar(e, mesaId, itemId);
  it.libre = String(texto ?? '').trim().slice(0, 80);
}
// La comanda lleva SOLO lo nuevo que se cocina. Las bebidas no van a cocina: las sirve el mozo.
export function mandar(e, mesaId) {
  const m = mesaDe(e, mesaId), nuevos = nuevosDe(m);
  if (!nuevos.length) return null;
  const copia = it => ({ item: it.id, nombre: it.nombre, cant: it.cant, eleccion: [...it.eleccion], nota: notaDe(it) });
  const platos = nuevos.filter(it => !it.bebida).map(copia), bebidas = nuevos.filter(it => it.bebida).map(copia);
  let comanda = null;
  if (platos.length) {
    comanda = { id: nuevoId('c'), numero: ++e.numeros.comanda, mesaId, titulo: tituloDe(m), hora: ya(), listo: false, entregado: false, items: platos };
    e.comandas.push(comanda);
    papel(e, 'comanda', m, { numero: comanda.numero, items: platos.map(x => ({ ...x })) });
  }
  nuevos.forEach(it => { it.enviado = true; });
  return { comanda, bebidas };
}
export function cambiarPersonas(e, mesaId, delta) {
  const m = mesaDe(e, mesaId);
  m.personas = Math.min(30, Math.max(1, (m.personas || 1) + delta));
}
// La mesa se cambia de sitio (a una libre) o se junta con otra que ya tiene pedido.
export function pasar(e, de, a) {
  const o = mesaDe(e, de), d = mesaDe(e, a);
  if (o === d || o.tipo || d.tipo) throw new Error('Elige otra mesa');
  if (!o.items.length) throw new Error('Esa mesa no tiene pedido');
  const juntar = d.items.length > 0;
  if (juntar && (o.pagos.length || d.pagos.length)) throw new Error('Una de las mesas ya pagó una parte: termina de cobrarla');
  d.items.push(...o.items);
  d.porConfirmar.push(...o.porConfirmar);
  d.personas = (juntar ? d.personas : 0) + o.personas;
  if (juntar) { d.abiertaEn = Math.min(d.abiertaEn, o.abiertaEn); d.pideCuenta = false; d.cuenta = null; }
  else Object.assign(d, { abiertaEn: o.abiertaEn, pideCuenta: o.pideCuenta, cuenta: o.cuenta, pagos: o.pagos, llama: o.llama ?? d.llama });
  e.comandas.forEach(c => { if (c.mesaId === de) { c.mesaId = a; c.titulo = tituloDe(d); } });
  liberar(e, o);
  return juntar;
}
// Pedir la cuenta: la precuenta sale en la caja, ya con cómo van a pagar si lo dijeron.
export function pedirCuenta(e, mesaId, { medio = '', comprobante = 'boleta', documento = '', razonSocial = '', entre = 1 } = {}) {
  const m = mesaDe(e, mesaId);
  if (!m.items.length) throw new Error('La mesa no tiene pedido');
  if (nuevosDe(m).length) throw new Error('Primero manda lo nuevo a cocina');
  m.pideCuenta = true; m.llama = null;
  m.cuenta = { medio, comprobante, documento: String(documento).trim(), razonSocial: String(razonSocial).trim(), entre: Math.min(20, Math.max(1, Number(entre) || 1)) };
  papel(e, 'precuenta', m, { personas: m.personas, cuenta: { ...m.cuenta }, total: faltaPagar(m), pagado: pagadoDe(m),
    items: m.items.map(({ nombre, cant, precio, eleccion }) => ({ nombre, cant, precio, eleccion })) });
}
export function entregar(e, comandaId) { const c = e.comandas.find(x => x.id === comandaId); if (c) { c.listo = true; c.entregado = true; } }

// ---------- celular del cliente (código QR de la mesa): nada va a cocina sin el mozo ----------
export function pedirDesdeCelular(e, mesaId, lineas) {
  const m = mesaDe(e, mesaId);
  if (!lineas?.length) throw new Error('Elige algo de la carta');
  for (const l of lineas) {
    const p = platoDe(e, l.prod);
    revisarEleccion(p, l.eleccion ?? []);
    if (p.quedan != null && p.quedan < l.cant) throw new Error(`Se acabó ${p.nombre}`);
  }
  m.porConfirmar.push(...lineas.map(l => ({ prod: l.prod, nombre: producto(e, l.prod).nombre, precio: producto(e, l.prod).precio, eleccion: l.eleccion ?? [], cant: l.cant })));
}
export function confirmarCliente(e, mesaId) {
  const m = mesaDe(e, mesaId);
  if (!m.porConfirmar.length) throw new Error('Ese pedido ya se atendió');
  m.porConfirmar.forEach(l => agregar(e, mesaId, l.prod, l.eleccion, l.cant));
  m.porConfirmar = [];
}
export function descartarCliente(e, mesaId) { mesaDe(e, mesaId).porConfirmar = []; }
export function llamar(e, mesaId, motivo) { mesaDe(e, mesaId).llama = { motivo: motivo === 'cuenta' ? 'cuenta' : 'mozo', hora: ya() }; }
export function atender(e, mesaId) { mesaDe(e, mesaId).llama = null; }

// ---------- cocina y papeles ----------
export function marcarListo(e, comandaId) {
  const c = e.comandas.find(x => x.id === comandaId);
  if (!c) throw new Error('Esa comanda ya no está');
  c.listo = true;
}
export function llevarPapel(e, papelId) { const p = e.papeles.find(x => x.id === papelId); if (p) p.llevado = true; }

// ---------- caja ----------
// Quitar algo que ya salió a cocina: lo hace la caja, con motivo, y el dueño lo ve en su día.
export function anular(e, mesaId, itemId, cant, motivo) {
  const m = mesaDe(e, mesaId), it = m.items.find(x => x.id === itemId);
  if (!it) throw new Error('Ese plato ya no está en el pedido');
  if (!MOTIVOS.includes(motivo)) throw new Error('Elige el motivo');
  if (!(cant >= 1 && cant <= it.cant)) throw new Error('Revisa la cantidad');
  if (totalDe(m.items) - it.precio * cant < pagadoDe(m)) throw new Error('Ya pagaron más que eso');
  it.cant -= cant;
  if (!it.cant) m.items = m.items.filter(x => x !== it);
  if (motivo !== 'Salió mal' && motivo !== 'Se acabó') devolver(e, it.prod, cant);
  e.anulados.push({ id: nuevoId('a'), hora: ya(), mesa: tituloDe(m), nombre: it.nombre, cant, monto: it.precio * cant, motivo });
  if (!it.bebida && it.enviado) {
    let resta = cant;
    for (const c of comandasDe(e, mesaId)) {
      const x = c.items.find(y => y.item === itemId);
      if (!x || c.listo) continue;
      const q = Math.min(resta, x.cant); x.cant -= q; resta -= q;
      c.items = c.items.filter(y => y.cant);
      if (!c.items.length) { c.listo = true; c.entregado = true; }
    }
    papel(e, 'anulacion', m, { motivo, items: [{ nombre: it.nombre, cant, eleccion: it.eleccion, nota: notaDe(it) }] });
  }
  if (!m.items.length) liberar(e, m);
}

// Lo que se cobra ahora: unos platos (seleccion), una parte (monto) o todo lo que falta.
export function porCobrar(m, { seleccion = null, monto = null } = {}) {
  if (seleccion) return sumar(m.items, it => it.precio * Math.min(it.cant, seleccion[it.id] || 0));
  return monto ?? faltaPagar(m);
}
// Qué impide cobrar. Vacío = se puede cobrar.
export function faltaParaCobrar(m, datos) {
  const { medio, recibe, comprobante, documento, razonSocial, seleccion } = datos;
  if (!m.items.length) return 'La mesa no tiene pedido';
  if (nuevosDe(m).length) return 'Hay cosas que todavía no se mandaron';
  if (seleccion && m.pagos.length) return 'Ya pagaron una parte: cobra lo que falta';
  const cobra = porCobrar(m, datos);
  if (!(cobra > 0)) return seleccion ? 'Marca lo que paga esta persona' : 'Escribe cuánto paga';
  if (cobra > faltaPagar(m)) return 'Es más de lo que falta pagar';
  if (!MEDIOS.includes(medio)) return 'Elige cómo paga';
  if (medio === 'EFECTIVO' && (recibe == null || recibe < cobra)) return 'Escribe con cuánto paga (no alcanza)';
  if (comprobante === 'factura') {
    if (!esRuc(documento)) return 'La factura pide un RUC de 11 dígitos';
    if (!String(razonSocial ?? '').trim()) return 'La factura pide la razón social';
  }
  if (comprobante === 'boleta' && documento && !esDni(documento) && !esRuc(documento)) return 'El DNI tiene 8 dígitos';
  return '';
}
export const numeroDe = (comp, n) => `${COMPROBANTES.find(x => x.id === comp).serie}-${String(n).padStart(6, '0')}`;

export function cobrar(e, mesaId, datos) {
  const m = mesaDe(e, mesaId), falta = faltaParaCobrar(m, datos);
  if (falta) throw new Error(falta);
  const monto = porCobrar(m, datos), sel = datos.seleccion;
  const pago = { medio: datos.medio, monto, recibe: datos.medio === 'EFECTIVO' ? datos.recibe : null };
  if (!sel && monto < faltaPagar(m)) { m.pagos.push(pago); return { parcial: true, pago, falta: faltaPagar(m) }; }
  const items = sel ? m.items.filter(it => sel[it.id] > 0).map(it => ({ ...it, cant: Math.min(it.cant, sel[it.id]) })) : m.items;
  const comp = datos.comprobante;
  const venta = { id: nuevoId('v'), mesa: tituloDe(m), hora: ya(), total: totalDe(items), pagos: sel ? [pago] : [...m.pagos, pago],
    comprobante: comp, numero: numeroDe(comp, ++e.numeros[comp]),
    cliente: comp === 'factura' ? `${datos.documento} · ${datos.razonSocial.trim()}` : comp === 'boleta' ? (datos.documento || '') : '',
    items: items.map(({ prod, nombre, precio, cant }) => ({ prod, nombre, precio, cant })) };
  e.ventas.push(venta);
  if (sel) {
    items.forEach(x => { m.items.find(it => it.id === x.id).cant -= x.cant; });
    m.items = m.items.filter(it => it.cant);
  }
  if (!sel || !m.items.length) {
    // En la mesa ya comieron: su cocina se despeja. Lo de llevar puede pagarse antes de salir.
    if (!m.tipo) comandasDe(e, mesaId).forEach(c => { c.listo = true; c.entregado = true; });
    e.papeles.forEach(p => { if (p.mesaId === mesaId && p.tipo === 'precuenta') p.llevado = true; });
    liberar(e, m);
  }
  return { parcial: false, venta, quedan: !!sel && e.mesas.includes(m) && m.items.length > 0 };
}

// ---------- dueño: la carta, el salón y el día ----------
export function editarPlato(e, id, { nombre, precio, quedan }) {
  const p = platoDe(e, id);
  if (nombre !== undefined) { const n = String(nombre).trim(); if (!n) throw new Error('El plato necesita un nombre'); p.nombre = n; }
  if (precio !== undefined) { if (!(precio > 0)) throw new Error('Escribe un precio, por ejemplo 25.00'); p.precio = precio; }
  if (quedan !== undefined) p.quedan = quedan === null ? null : Math.max(0, Math.floor(quedan));
}
export function agregarPlato(e, { nombre, precio, grupo }) {
  const n = String(nombre ?? '').trim();
  if (!n) throw new Error('Escribe el nombre del plato');
  if (e.carta.some(p => p.nombre.toLowerCase() === n.toLowerCase())) throw new Error(`Ya hay un plato «${n}»`);
  if (!(precio > 0)) throw new Error('Escribe el precio, por ejemplo 25.00');
  if (!GRUPOS.includes(grupo)) throw new Error('Elige dónde va');
  e.carta.push({ id: nuevoId('d'), grupo, nombre: n, precio, detalle: '', quedan: null, opciones: [] });
}
export function quitarPlato(e, id) { platoDe(e, id); e.carta = e.carta.filter(p => p.id !== id); }
const opcionDe = (e, id, g) => { const o = platoDe(e, id).opciones[g]; if (!o) throw new Error('Esa parte del menú no existe'); return o; };
export function alternarOpcion(e, id, g, nombre) { const x = opcionDe(e, id, g).de.find(y => y.nombre === nombre); if (x) x.agotado = !x.agotado; }
export function agregarOpcion(e, id, g, nombre) {
  const o = opcionDe(e, id, g), n = String(nombre ?? '').trim();
  if (!n) throw new Error('Escribe el nombre');
  if (o.de.some(x => x.nombre.toLowerCase() === n.toLowerCase())) throw new Error(`«${n}» ya está`);
  o.de.push({ nombre: n, agotado: false });
}
export function quitarOpcion(e, id, g, nombre) {
  const o = opcionDe(e, id, g);
  if (o.de.length < 2) throw new Error('Tiene que quedar al menos una');
  o.de = o.de.filter(x => x.nombre !== nombre);
}
export function agregarMesa(e) {
  const nums = mesasDelSalon(e).map(m => Number(m.nombre)).filter(Number.isFinite);
  e.mesas.push(mesaNueva(nuevoId('m'), String((nums.length ? Math.max(...nums) : 0) + 1), 4));
}
export function quitarMesa(e, mesaId) {
  const m = mesaDe(e, mesaId);
  if (m.items.length) throw new Error(`La mesa ${m.nombre} tiene un pedido: cóbrala antes de quitarla`);
  e.mesas = e.mesas.filter(x => x !== m);
}
export function renombrarMesa(e, mesaId, nombre) {
  const m = mesaDe(e, mesaId), n = String(nombre).trim();
  if (!n) throw new Error('La mesa necesita un nombre');
  if (mesasDelSalon(e).some(x => x !== m && x.nombre.toLowerCase() === n.toLowerCase())) throw new Error(`Ya hay una mesa ${n}`);
  m.nombre = n;
  comandasDe(e, mesaId).forEach(c => { if (!c.entregado) c.titulo = tituloDe(m); });
}
export function cambiarSillas(e, mesaId, delta) { const m = mesaDe(e, mesaId); m.sillas = Math.min(20, Math.max(1, m.sillas + delta)); }

export function resumenDelDia(e) {
  const total = sumar(e.ventas, v => v.total), platos = new Map();
  e.ventas.forEach(v => v.items.forEach(it => platos.set(it.nombre, (platos.get(it.nombre) || 0) + it.cant)));
  const pagos = [...e.ventas.flatMap(v => v.pagos), ...e.mesas.flatMap(m => m.pagos)];
  return {
    total, cuentas: e.ventas.length, promedio: e.ventas.length ? Math.round(total / e.ventas.length) : 0,
    porMedio: MEDIOS.map(medio => ({ medio, total: sumar(pagos.filter(p => p.medio === medio), p => p.monto) })),
    masPedidos: [...platos].map(([nombre, cant]) => ({ nombre, cant })).sort((a, b) => b.cant - a.cant).slice(0, 5),
    enMesas: sumar(e.mesas, faltaPagar), anulado: sumar(e.anulados, a => a.monto),
  };
}

// ---------- un día ya empezado, para que la demo no abra vacía ----------
export function estadoDeEjemplo(base = Date.now()) {
  const antes = paso; let n = 0;
  const en = min => { paso = { id: `s${n++}`, n: 0, hora: base - min * 60000 }; };
  const e = estadoVacio();
  e.carta.forEach(p => { p.quedan = null; });
  Object.assign(e.numeros, { boleta: 122, factura: 17, nota: 40, comanda: 24 });
  const M = (s, c = 'Sopa de casa') => ['menu', [c, s]], X = (s, c = 'Causa') => ['menu-ejec', [c, s]];
  const pedir = (id, hace, lineas, personas) => {
    en(hace);
    lineas.forEach(([[prod, el = []], cant, nota]) => { agregar(e, id, prod, el, cant); if (nota) alternarNota(e, id, mesaDe(e, id).items.at(-1).id, nota); });
    if (personas) mesaDe(e, id).personas = personas;
    mandar(e, id);
  };
  const vender = (hace, medio, comprobante, lineas, mas = {}) => {
    const mesa = ['m2', 'm9', 'm11', 'm4', 'm12', 'm6'][e.ventas.length];
    pedir(mesa, hace + 35, lineas); en(hace);
    cobrar(e, mesa, { medio, comprobante, recibe: 100000, ...mas });
    e.ventas.at(-1).pagos.forEach(p => { if (p.recibe) p.recibe = montosRapidos(p.monto)[1]; });
  };
  vender(190, 'YAPE', 'boleta', [[M('Ají de gallina'), 2], [['inca'], 2]]);
  vender(165, 'EFECTIVO', 'boleta', [[['ceviche'], 1], [['lomo'], 1], [['chicha'], 1]]);
  vender(120, 'TARJETA', 'factura', [[X('Lomo saltado'), 4], [['limonada'], 2]], { documento: '20123456789', razonSocial: 'Empresa de ejemplo SAC' });
  vender(95, 'EFECTIVO', 'nota', [[M('Pescado frito'), 3], [['agua'], 3]]);
  vender(70, 'YAPE', 'boleta', [[['aji'], 2], [['coca'], 2]]);
  vender(40, 'YAPE', 'boleta', [[M('Tallarín verde'), 2], [['chicha'], 1]]);
  pedir('m8', 55, [[['tallarin'], 1], [['lomo'], 1], [['coca'], 2]], 2);
  pedir('m3', 48, [[M('Ají de gallina'), 2], [M('Pescado frito', 'Ensalada'), 1], [['chicharron'], 1], [['chicha'], 1]], 4);
  pedir('m7', 41, [[M('Lentejas con seco'), 4], [['ceviche'], 1]], 4);
  pedir('m1', 25, [[['lomo'], 1], [['inca'], 2]], 2);
  e.comandas.forEach(c => { c.listo = true; c.entregado = true; });
  pedir('m1', 18, [[['aji'], 1, 'Poco ají']], 2);
  pedir('m5', 10, [[['ceviche'], 2], [['limonada'], 1]], 3);
  pedir('m10', 5, [[X('Lomo saltado'), 3], [X('Chicharrón de pescado', 'Papa a la huancaína'), 2]], 5);
  en(8); const f = nuevoPedido(e, 'llevar', { cliente: 'Rosa', telefono: '' });
  pedir(f.id, 7, [[M('Ají de gallina'), 2]]);
  en(30); anular(e, 'm7', e.mesas[6].items[1].id, 1, 'Se demoró mucho');
  e.papeles.forEach(p => { p.llevado = true; });
  en(3); pedirCuenta(e, 'm3', { medio: 'YAPE', comprobante: 'boleta', entre: 2 });
  en(2); pedirCuenta(e, 'm8', {});
  en(1); pedirDesdeCelular(e, 'm6', [{ prod: 'menu', eleccion: ['Ensalada', 'Pescado frito'], cant: 2 }, { prod: 'chicha', eleccion: [], cant: 1 }]);
  producto(e, 'ceviche').quedan = 4;
  producto(e, 'arroz-mariscos').quedan = 0;
  paso = antes;
  return e;
}

// ---------- los pasos ----------
const ACCIONES = { nuevoPedido, quitarPedido, agregar, cambiarCantidad, alternarNota, escribirNota, mandar, cambiarPersonas, pasar, pedirCuenta, entregar,
  pedirDesdeCelular, confirmarCliente, descartarCliente, llamar, atender, marcarListo, llevarPapel, anular, cobrar,
  editarPlato, agregarPlato, quitarPlato, alternarOpcion, agregarOpcion, quitarOpcion, agregarMesa, quitarMesa, renombrarMesa, cambiarSillas };

export const esPaso = p => !!p && /^[\w-]{1,60}$/.test(p.id) && Number.isFinite(p.seq) && Number.isFinite(p.hora) && Array.isArray(p.args)
  && (p.tipo === 'inicio' || p.tipo === 'deshacer' || Object.hasOwn(ACCIONES, p.tipo));
// El orden lo da `seq` (cada aparato usa uno más que el mayor que vio), no el reloj:
// una tablet con la hora mal puesta no desordena nada.
export const enOrden = pasos => [...pasos].sort((a, b) => a.seq - b.seq || (a.id < b.id ? -1 : 1));

// Aplica un paso sobre una COPIA: si algo falla, el estado de antes queda intacto.
export function aplicar(e, p) {
  const copia = structuredClone(e);
  paso = { id: p.id, n: 0, hora: p.hora };
  try { const res = ACCIONES[p.tipo](copia, ...p.args); return { e: copia, res }; } finally { paso = null; }
}
export function estadoDesde(pasos, base) {
  const fuera = new Set(pasos.filter(p => p.tipo === 'deshacer').map(p => p.args[0]));
  const vivos = enOrden(pasos).filter(p => p.tipo !== 'deshacer' && !fuera.has(p.id));
  const desde = vivos.findLastIndex(p => p.tipo === 'inicio');
  let e = estadoDeEjemplo(desde < 0 ? base : Number(vivos[desde].args[0]) || base);
  for (const p of vivos.slice(desde + 1)) {
    if (p.tipo === 'inicio') continue;
    try { ({ e } = aplicar(e, p)); } catch { /* otro aparato se adelantó (ya se cobró, ya se quitó): ese paso no cuenta */ }
  }
  return e;
}
