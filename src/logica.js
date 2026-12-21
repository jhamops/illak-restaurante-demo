// Reglas del restaurante de la demo. Sin pantalla: se prueban con `npm test`.
// Toda la plata se lleva en CÉNTIMOS (enteros) para que nunca falte ni sobre un sol.

export const CARTA = [
  { id: 'menu', grupo: 'Menú del día', nombre: 'Menú (sopa + segundo)', precio: 1200, nota: 'Sopa de casa y elige el segundo' },
  { id: 'menu-ejec', grupo: 'Menú del día', nombre: 'Menú ejecutivo', precio: 1800, nota: 'Entrada, segundo, postre y refresco' },
  { id: 'ceviche', grupo: 'Carta', nombre: 'Ceviche de pescado', precio: 3200 },
  { id: 'lomo', grupo: 'Carta', nombre: 'Lomo saltado', precio: 3000 },
  { id: 'aji', grupo: 'Carta', nombre: 'Ají de gallina', precio: 2400 },
  { id: 'chicharron', grupo: 'Carta', nombre: 'Chicharrón de pescado', precio: 2800 },
  { id: 'arroz-mariscos', grupo: 'Carta', nombre: 'Arroz con mariscos', precio: 3400 },
  { id: 'tallarin', grupo: 'Carta', nombre: 'Tallarín saltado', precio: 2600 },
  { id: 'inca', grupo: 'Bebidas', nombre: 'Inca Kola 500 ml', precio: 500 },
  { id: 'coca', grupo: 'Bebidas', nombre: 'Coca-Cola 500 ml', precio: 500 },
  { id: 'chicha', grupo: 'Bebidas', nombre: 'Chicha morada (jarra)', precio: 1050 },
  { id: 'limonada', grupo: 'Bebidas', nombre: 'Limonada (jarra)', precio: 1200 },
  { id: 'agua', grupo: 'Bebidas', nombre: 'Agua sin gas', precio: 300 },
];

export const NOTAS = ['Sin cebolla', 'Poco ají', 'Sin sal', 'Para llevar', 'Bien cocido'];
export const NOTAS_BEBIDA = ['Helada', 'Al tiempo', 'Sin hielo', 'Para llevar'];
export const notasDe = prod => producto(prod)?.grupo === 'Bebidas' ? NOTAS_BEBIDA : NOTAS;
export const MEDIOS = ['EFECTIVO', 'YAPE', 'TARJETA'];
export const COMPROBANTES = [
  { id: 'boleta', nombre: 'Boleta', serie: 'B001' },
  { id: 'factura', nombre: 'Factura', serie: 'F001' },
  { id: 'nota', nombre: 'Nota de venta', serie: 'NV01' },
];

export const producto = id => CARTA.find(p => p.id === id);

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

export const subtotal = item => producto(item.prod).precio * item.cant;
export const totalDe = items => items.reduce((s, it) => s + subtotal(it), 0);

export function estadoDe(mesa) {
  if (!mesa.items.length) return 'libre';
  return mesa.pideCuenta ? 'cuenta' : 'comiendo';
}

let semilla = 0;
const nuevoId = p => `${p}${Date.now().toString(36)}${(semilla++).toString(36)}`;

export function mesasIniciales() {
  return Array.from({ length: 12 }, (_, i) => ({
    id: `m${i + 1}`, nombre: String(i + 1), sillas: [2, 4, 4, 6][i % 4], personas: 0,
    abiertaEn: null, pideCuenta: false, items: [],
  }));
}

export function estadoVacio() {
  return { version: 1, mesas: mesasIniciales(), comandas: [], ventas: [], numeros: { boleta: 0, factura: 0, nota: 0, comanda: 0 } };
}

// Un día ya empezado, para que la demo no abra vacía.
export function estadoDeEjemplo(ahora = Date.now()) {
  const e = estadoVacio();
  e.numeros = { boleta: 122, factura: 17, nota: 40, comanda: 30 };
  const min = m => ahora - m * 60000;
  const llenar = (n, personas, hace, lineas, { cuenta = false, nuevo = [] } = {}) => {
    const m = e.mesas[n - 1];
    m.personas = personas; m.abiertaEn = min(hace); m.pideCuenta = cuenta;
    m.items = lineas.map(([prod, cant, nota = '']) => ({ id: nuevoId('i'), prod, cant, nota, enviado: true }))
      .concat(nuevo.map(([prod, cant, nota = '']) => ({ id: nuevoId('i'), prod, cant, nota, enviado: false })));
    return m;
  };
  llenar(1, 2, 25, [['lomo', 1], ['aji', 1, 'Poco ají'], ['inca', 2]]);
  llenar(3, 4, 48, [['menu', 3], ['chicharron', 1], ['chicha', 1]], { cuenta: true });
  llenar(5, 3, 12, [['ceviche', 2], ['limonada', 1]]);
  llenar(7, 4, 41, [['menu', 4], ['ceviche', 1]], { nuevo: [['menu', 1, 'Sin cebolla'], ['inca', 2]] });
  llenar(8, 2, 55, [['arroz-mariscos', 1], ['tallarin', 1], ['coca', 2]], { cuenta: true });
  llenar(10, 5, 6, [['menu-ejec', 5]]);
  // Cocina: lo que se mandó hace poco y todavía no sale.
  for (const [n, hace, lineas] of [[10, 5, [['menu-ejec', 5]]], [5, 10, [['ceviche', 2]]], [1, 18, [['aji', 1, 'Poco ají']]]]) {
    e.numeros.comanda++;
    e.comandas.push({ id: nuevoId('c'), numero: e.numeros.comanda, mesa: String(n), hora: min(hace), listo: false,
      items: lineas.map(([prod, cant, nota = '']) => ({ prod, cant, nota })) });
  }
  // Ventas de la mañana.
  const ventas = [
    [190, 'YAPE', 'boleta', [['menu', 2], ['inca', 2]]],
    [165, 'EFECTIVO', 'boleta', [['ceviche', 1], ['lomo', 1], ['chicha', 1]]],
    [120, 'TARJETA', 'factura', [['menu-ejec', 4], ['limonada', 2]]],
    [95, 'EFECTIVO', 'nota', [['menu', 3], ['agua', 3]]],
    [70, 'YAPE', 'boleta', [['aji', 2], ['coca', 2]]],
    [40, 'YAPE', 'boleta', [['menu', 2], ['chicha', 1]]],
  ];
  for (const [hace, medio, comp, lineas] of ventas) {
    const items = lineas.map(([prod, cant]) => ({ prod, cant, nota: '' }));
    e.numeros[comp]++;
    e.ventas.push({ id: nuevoId('v'), mesa: String(1 + (hace % 12)), hora: min(hace), total: totalDe(items), medio,
      comprobante: comp, numero: numeroDe(comp, e.numeros[comp]), items, cliente: '' });
  }
  return e;
}

export function numeroDe(comp, n) {
  const c = COMPROBANTES.find(x => x.id === comp);
  return `${c.serie}-${String(n).padStart(6, '0')}`;
}

const mesaDe = (e, id) => {
  const m = e.mesas.find(x => x.id === id);
  if (!m) throw new Error('Esa mesa no existe');
  return m;
};

export function agregar(e, mesaId, prod, ahora = Date.now()) {
  const m = mesaDe(e, mesaId);
  if (!producto(prod)) throw new Error('Ese plato no está en la carta');
  if (!m.abiertaEn) { m.abiertaEn = ahora; m.personas = m.personas || Math.min(2, m.sillas); }
  m.pideCuenta = false;
  const igual = m.items.find(it => !it.enviado && it.prod === prod && !it.nota);
  if (igual) igual.cant++;
  else m.items.push({ id: nuevoId('i'), prod, cant: 1, nota: '', enviado: false });
  return e;
}

// Solo lo que todavía no salió a cocina se puede cambiar o quitar desde el pedido.
export function cambiarCantidad(e, mesaId, itemId, delta) {
  const m = mesaDe(e, mesaId);
  const it = m.items.find(x => x.id === itemId);
  if (!it || it.enviado) return e;
  it.cant += delta;
  if (it.cant <= 0) m.items = m.items.filter(x => x !== it);
  if (!m.items.length) liberar(m);
  return e;
}

export function alternarNota(e, mesaId, itemId, nota) {
  const it = mesaDe(e, mesaId).items.find(x => x.id === itemId);
  if (!it || it.enviado) return e;
  const notas = it.nota ? it.nota.split(' · ') : [];
  it.nota = (notas.includes(nota) ? notas.filter(n => n !== nota) : [...notas, nota]).join(' · ');
  return e;
}

export const nuevosDe = mesa => mesa.items.filter(it => !it.enviado);

// La comanda lleva SOLO lo nuevo. Mandar dos veces no duplica nada.
export function mandarACocina(e, mesaId, ahora = Date.now()) {
  const m = mesaDe(e, mesaId);
  const nuevos = nuevosDe(m);
  if (!nuevos.length) return null;
  e.numeros.comanda++;
  const comanda = { id: nuevoId('c'), numero: e.numeros.comanda, mesa: m.nombre, hora: ahora, listo: false,
    items: nuevos.map(({ prod, cant, nota }) => ({ prod, cant, nota })) };
  e.comandas.push(comanda);
  nuevos.forEach(it => { it.enviado = true; });
  return comanda;
}

export function marcarListo(e, comandaId) {
  const c = e.comandas.find(x => x.id === comandaId);
  if (c) c.listo = true;
  return e;
}

export function pedirCuenta(e, mesaId) {
  const m = mesaDe(e, mesaId);
  if (!m.items.length) throw new Error('La mesa no tiene pedido');
  m.pideCuenta = true;
  return e;
}

export function vuelto(total, recibe) {
  if (recibe == null) return null;
  return recibe - total;
}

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

export const esRuc = t => /^(10|15|17|20)\d{9}$/.test(String(t).trim());
export const esDni = t => /^\d{8}$/.test(String(t).trim());

// Qué impide cobrar. Vacío = se puede cobrar.
export function faltaParaCobrar(mesa, { medio, recibe, comprobante, documento, razonSocial }) {
  const total = totalDe(mesa.items);
  if (!mesa.items.length) return 'La mesa no tiene pedido';
  if (nuevosDe(mesa).length) return 'Hay platos que no salieron a cocina';
  if (!MEDIOS.includes(medio)) return 'Elige cómo paga';
  if (medio === 'EFECTIVO' && (recibe == null || recibe < total)) return 'Escribe con cuánto paga (no alcanza)';
  if (comprobante === 'factura') {
    if (!esRuc(documento)) return 'La factura pide un RUC de 11 dígitos';
    if (!String(razonSocial ?? '').trim()) return 'La factura pide la razón social';
  }
  if (comprobante === 'boleta' && documento && !esDni(documento) && !esRuc(documento)) return 'El DNI tiene 8 dígitos';
  return '';
}

export function cobrar(e, mesaId, datos, ahora = Date.now()) {
  const m = mesaDe(e, mesaId);
  const falta = faltaParaCobrar(m, datos);
  if (falta) throw new Error(falta);
  const comp = datos.comprobante;
  e.numeros[comp]++;
  const venta = {
    id: nuevoId('v'), mesa: m.nombre, hora: ahora, total: totalDe(m.items), medio: datos.medio,
    recibe: datos.medio === 'EFECTIVO' ? datos.recibe : null,
    comprobante: comp, numero: numeroDe(comp, e.numeros[comp]),
    cliente: comp === 'factura' ? `${datos.documento} · ${datos.razonSocial.trim()}` : (datos.documento || ''),
    items: m.items.map(({ prod, cant, nota }) => ({ prod, cant, nota })), personas: m.personas,
  };
  e.ventas.push(venta);
  // Lo que la mesa tenía en cocina sale de la lista: ya comieron.
  e.comandas.forEach(c => { if (c.mesa === m.nombre) c.listo = true; });
  liberar(m);
  return venta;
}

function liberar(m) {
  m.items = []; m.pideCuenta = false; m.abiertaEn = null; m.personas = 0;
}

// Partir la cuenta en partes iguales sin perder céntimos: las primeras partes llevan el céntimo que sobra.
export function partes(total, n) {
  const k = Math.max(1, Math.floor(n));
  const base = Math.floor(total / k), sobra = total - base * k;
  return Array.from({ length: k }, (_, i) => base + (i < sobra ? 1 : 0));
}

export function resumenDelDia(e) {
  const total = e.ventas.reduce((s, v) => s + v.total, 0);
  const porMedio = MEDIOS.map(m => ({ medio: m, total: e.ventas.filter(v => v.medio === m).reduce((s, v) => s + v.total, 0) }));
  const platos = new Map();
  e.ventas.forEach(v => v.items.forEach(it => platos.set(it.prod, (platos.get(it.prod) || 0) + it.cant)));
  const masPedidos = [...platos].map(([prod, cant]) => ({ prod, cant })).sort((a, b) => b.cant - a.cant).slice(0, 5);
  const enMesas = e.mesas.reduce((s, m) => s + totalDe(m.items), 0);
  return { total, cuentas: e.ventas.length, promedio: e.ventas.length ? Math.round(total / e.ventas.length) : 0, porMedio, masPedidos, enMesas };
}

// Editar el salón: una mesa con pedido no se quita ni se renombra a un nombre repetido.
export function agregarMesa(e) {
  const nums = e.mesas.map(m => Number(m.nombre)).filter(Number.isFinite);
  const nombre = String((nums.length ? Math.max(...nums) : 0) + 1);
  e.mesas.push({ id: nuevoId('m'), nombre, sillas: 4, personas: 0, abiertaEn: null, pideCuenta: false, items: [] });
  return e;
}

export function quitarMesa(e, mesaId) {
  const m = mesaDe(e, mesaId);
  if (m.items.length) throw new Error(`La mesa ${m.nombre} tiene un pedido: cóbrala antes de quitarla`);
  e.mesas = e.mesas.filter(x => x !== m);
  return e;
}

export function renombrarMesa(e, mesaId, nombre) {
  const m = mesaDe(e, mesaId);
  const n = String(nombre).trim();
  if (!n) throw new Error('La mesa necesita un nombre');
  if (e.mesas.some(x => x !== m && x.nombre.toLowerCase() === n.toLowerCase())) throw new Error(`Ya hay una mesa ${n}`);
  m.nombre = n;
  return e;
}

export function cambiarSillas(e, mesaId, delta) {
  const m = mesaDe(e, mesaId);
  m.sillas = Math.min(20, Math.max(1, m.sillas + delta));
  return e;
}

export function cambiarPersonas(e, mesaId, delta) {
  const m = mesaDe(e, mesaId);
  m.personas = Math.min(30, Math.max(1, (m.personas || 1) + delta));
  return e;
}
