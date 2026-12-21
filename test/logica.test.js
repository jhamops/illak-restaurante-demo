import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logica.js';

const mesa = (e, id) => e.mesas.find(m => m.id === id);
const MENU = ['Sopa de casa', 'Pescado frito'];
const YAPE = { medio: 'YAPE', comprobante: 'boleta' };
const con = (id, ...prods) => { const e = L.estadoVacio(); prods.forEach(p => L.agregar(e, id, p, p === 'menu' ? MENU : [])); return e; };

test('la plata va en céntimos y vacío no es cero', () => {
  assert.equal(L.soles(123456), 'S/ 1,234.56');
  assert.equal(L.leerSoles('12,5'), 1250);
  assert.equal(L.leerSoles(''), null);
  assert.equal(L.leerSoles('abc'), null);
  assert.deepEqual(L.partes(10000, 3), [3334, 3333, 3333]);
  assert.deepEqual(L.montosRapidos(7450), [7450, 8000, 10000, 20000]);
});

test('el menú pide elegir entrada y segundo, y la cocina los ve', () => {
  const e = L.estadoVacio();
  assert.throws(() => L.agregar(e, 'm1', 'menu', []), /Falta elegir: Entrada/);
  assert.throws(() => L.agregar(e, 'm1', 'menu', ['Sopa de casa']), /Falta elegir: Segundo/);
  L.agregar(e, 'm1', 'menu', MENU);
  assert.deepEqual(L.mandar(e, 'm1').comanda.items[0].eleccion, MENU);
  L.alternarOpcion(e, 'menu', 1, 'Pescado frito');
  assert.throws(() => L.agregar(e, 'm1', 'menu', MENU), /Se acabó Pescado frito/);
});

test('la comanda lleva solo lo nuevo, las bebidas no van a cocina y mandar dos veces no duplica', () => {
  const e = con('m1', 'lomo', 'inca');
  const r = L.mandar(e, 'm1');
  assert.deepEqual(r.comanda.items.map(i => i.nombre), ['Lomo saltado']);
  assert.deepEqual(r.bebidas.map(i => i.nombre), ['Inca Kola 500 ml']);
  assert.equal(L.mandar(e, 'm1'), null);
  L.agregar(e, 'm1', 'agua');
  assert.equal(L.mandar(e, 'm1').comanda, null, 'solo bebidas: no sale comanda');
  assert.equal(e.comandas.length, 1);
  assert.equal(e.papeles.length, 1, 'un solo papel en la caja');
});

test('la tablet no quita lo que ya se mandó', () => {
  const e = con('m1', 'lomo'); L.mandar(e, 'm1');
  assert.throws(() => L.cambiarCantidad(e, 'm1', mesa(e, 'm1').items[0].id, -1), /lo quita la caja/);
});

test('la caja quita con motivo: avisa a cocina, baja la cuenta y queda para el dueño', () => {
  const e = con('m1', 'lomo', 'lomo'); L.mandar(e, 'm1');
  const id = mesa(e, 'm1').items[0].id;
  assert.throws(() => L.anular(e, 'm1', id, 1, ''), /motivo/);
  L.anular(e, 'm1', id, 1, 'Salió mal');
  assert.equal(L.totalDe(mesa(e, 'm1').items), 3000);
  assert.equal(e.comandas[0].items[0].cant, 1);
  assert.equal(e.papeles.at(-1).tipo, 'anulacion');
  assert.equal(L.resumenDelDia(e).anulado, 3000);
  L.anular(e, 'm1', id, 1, 'Se anotó mal');
  assert.equal(L.estadoDe(mesa(e, 'm1')), 'libre');
  assert.ok(e.comandas[0].listo, 'cocina ya no la espera');
});

test('lo que queda se descuenta al pedir y vuelve al arrepentirse', () => {
  const e = L.estadoVacio(); L.editarPlato(e, 'ceviche', { quedan: 2 });
  L.agregar(e, 'm1', 'ceviche'); L.agregar(e, 'm2', 'ceviche');
  assert.throws(() => L.agregar(e, 'm3', 'ceviche'), /Se acabó/);
  L.cambiarCantidad(e, 'm2', mesa(e, 'm2').items[0].id, -1);
  assert.equal(L.producto(e, 'ceviche').quedan, 1);
});

test('cambiar el precio no cambia lo ya pedido', () => {
  const e = con('m1', 'lomo'); L.editarPlato(e, 'lomo', { precio: 3500 }); L.agregar(e, 'm1', 'lomo');
  assert.equal(L.totalDe(mesa(e, 'm1').items), 6500);
});

test('pedir la cuenta saca la precuenta con lo que dijo el cliente', () => {
  const e = con('m1', 'lomo');
  assert.throws(() => L.pedirCuenta(e, 'm1'), /manda lo nuevo/);
  L.mandar(e, 'm1'); L.pedirCuenta(e, 'm1', { medio: 'TARJETA', comprobante: 'factura', documento: '20123456789', entre: 2 });
  assert.equal(L.estadoDe(mesa(e, 'm1')), 'cuenta');
  const p = e.papeles.at(-1);
  assert.equal(p.tipo, 'precuenta'); assert.equal(p.total, 3000); assert.equal(p.cuenta.medio, 'TARJETA');
  L.agregar(e, 'm1', 'inca');
  assert.equal(L.estadoDe(mesa(e, 'm1')), 'comiendo', 'si piden más, sigue comiendo');
});

test('cobrar: qué lo impide', () => {
  const e = con('m1', 'ceviche'), m = () => mesa(e, 'm1'), ef = { medio: 'EFECTIVO', recibe: 5000, comprobante: 'boleta' };
  assert.match(L.faltaParaCobrar(m(), ef), /no se mandaron/);
  L.mandar(e, 'm1');
  assert.match(L.faltaParaCobrar(m(), { ...ef, recibe: 3000 }), /no alcanza/);
  assert.match(L.faltaParaCobrar(m(), { ...ef, recibe: null }), /no alcanza/);
  assert.match(L.faltaParaCobrar(m(), { medio: 'YAPE', comprobante: 'factura', documento: '12345678' }), /RUC/);
  assert.match(L.faltaParaCobrar(m(), { ...YAPE, monto: 9999 }), /más de lo que falta/);
  assert.equal(L.faltaParaCobrar(m(), ef), '');
});

test('pagar por partes con medios distintos: una sola boleta y no se pierde un céntimo', () => {
  const e = con('m1', 'lomo', 'ceviche', 'chicha'); L.mandar(e, 'm1');
  const total = L.totalDe(mesa(e, 'm1').items);
  const r1 = L.cobrar(e, 'm1', { ...YAPE, monto: L.partes(total, 3)[0] });
  assert.ok(r1.parcial); assert.equal(e.ventas.length, 0);
  L.cobrar(e, 'm1', { medio: 'EFECTIVO', recibe: 5000, comprobante: 'boleta', monto: L.partes(r1.falta, 2)[0] });
  const r = L.cobrar(e, 'm1', { medio: 'TARJETA', comprobante: 'boleta' });
  assert.equal(r.venta.pagos.reduce((s, p) => s + p.monto, 0), total);
  assert.equal(L.estadoDe(mesa(e, 'm1')), 'libre');
  const d = L.resumenDelDia(e);
  assert.equal(d.total, total); assert.equal(d.porMedio.reduce((s, x) => s + x.total, 0), total);
});

test('cada uno lo suyo: comprobante propio y la mesa sigue con el resto', () => {
  const e = con('m1', 'lomo', 'lomo', 'inca'); L.mandar(e, 'm1');
  const [lomo, inca] = mesa(e, 'm1').items;
  assert.match(L.faltaParaCobrar(mesa(e, 'm1'), { ...YAPE, seleccion: {} }), /Marca lo que paga/);
  const r = L.cobrar(e, 'm1', { ...YAPE, seleccion: { [lomo.id]: 1, [inca.id]: 1 } });
  assert.equal(r.venta.total, 3500); assert.equal(r.quedan, true);
  assert.equal(L.totalDe(mesa(e, 'm1').items), 3000);
  assert.equal(L.cobrar(e, 'm1', YAPE).venta.numero, 'B001-000002');
  assert.equal(L.estadoDe(mesa(e, 'm1')), 'libre');
});

test('cambiar y juntar mesas lleva el pedido y su comanda', () => {
  const e = con('m1', 'lomo'); L.mandar(e, 'm1');
  assert.equal(L.pasar(e, 'm1', 'm2'), false);
  assert.equal(e.comandas[0].titulo, 'Mesa 2'); assert.equal(L.estadoDe(mesa(e, 'm1')), 'libre');
  L.agregar(e, 'm3', 'inca'); L.mandar(e, 'm3');
  assert.equal(L.pasar(e, 'm2', 'm3'), true);
  assert.equal(L.totalDe(mesa(e, 'm3').items), 3500);
  L.renombrarMesa(e, 'm3', 'Terraza'); assert.equal(e.comandas[0].titulo, 'Mesa Terraza');
  L.cobrar(e, 'm3', YAPE); assert.ok(e.comandas.every(c => c.listo));
});

test('para llevar y delivery: piden sus datos y pagar antes no los borra de la cocina', () => {
  const e = L.estadoVacio();
  assert.throws(() => L.nuevoPedido(e, 'llevar', {}), /nombre/);
  assert.throws(() => L.nuevoPedido(e, 'delivery', { cliente: 'Luis' }), /dirección/);
  const m = L.nuevoPedido(e, 'llevar', { cliente: 'Rosa' });
  L.agregar(e, m.id, 'lomo'); L.mandar(e, m.id); L.cobrar(e, m.id, YAPE);
  assert.equal(L.pedidosFuera(e).length, 0);
  assert.equal(e.comandas[0].listo, false);
  L.marcarListo(e, e.comandas[0].id); assert.equal(L.porLlevar(e).length, 1);
});

test('lo que pide el cliente desde su celular no va a cocina sin el mozo', () => {
  const e = L.estadoVacio();
  L.pedirDesdeCelular(e, 'm1', [{ prod: 'menu', eleccion: MENU, cant: 2 }]);
  assert.equal(e.comandas.length, 0); assert.equal(mesa(e, 'm1').items.length, 0);
  L.confirmarCliente(e, 'm1'); L.mandar(e, 'm1');
  assert.equal(e.comandas[0].items[0].cant, 2);
  assert.throws(() => L.confirmarCliente(e, 'm1'), /ya se atendió/);
});

test('el salón protege las mesas con pedido y los nombres repetidos', () => {
  const e = con('m1', 'lomo'); L.agregarMesa(e);
  assert.equal(e.mesas.at(-1).nombre, '13');
  assert.throws(() => L.quitarMesa(e, 'm1'), /tiene un pedido/);
  assert.throws(() => L.renombrarMesa(e, 'm2', '3'), /Ya hay/);
});

test('el día de ejemplo cuadra', () => {
  const e = L.estadoDeEjemplo(1e12), r = L.resumenDelDia(e);
  assert.equal(r.total, r.porMedio.reduce((s, x) => s + x.total, 0));
  assert.deepEqual(L.estadoDeEjemplo(1e12), e, 'todos los aparatos arman el mismo día');
});

// ---------- los pasos (varios aparatos a la vez) ----------
const paso = (id, seq, tipo, ...args) => ({ id, seq, hora: 1e12 + seq, tipo, args });
const base = [paso('t-0', 1, 'inicio', 1e12)];

test('la tablet y la caja trabajan a la vez y no se pisan, llegue en el orden que llegue', () => {
  const ps = [...base, paso('t-1', 2, 'agregar', 'm2', 'lomo', []), paso('c-1', 2, 'cobrar', 'm8', YAPE), paso('t-2', 3, 'mandar', 'm2')];
  const e = L.estadoDesde(ps, 0);
  assert.equal(mesa(e, 'm2').items.length, 1); assert.equal(L.estadoDe(mesa(e, 'm8')), 'libre');
  assert.deepEqual(L.estadoDesde([...ps].reverse(), 0), e);
});
test('si dos cajas cobran la misma mesa a la vez, se cobra una sola vez', () => {
  const e = L.estadoDesde([...base, paso('a-1', 2, 'cobrar', 'm8', YAPE), paso('b-1', 2, 'cobrar', 'm8', YAPE)], 0);
  assert.equal(e.ventas.length, L.estadoDeEjemplo(1e12).ventas.length + 1);
});
test('deshacer quita un solo paso y respeta lo que hicieron los demás', () => {
  const e = L.estadoDesde([...base, paso('t-1', 2, 'pedirCuenta', 'm1', {}), paso('t-2', 3, 'agregar', 'm2', 'lomo', []), paso('t-3', 4, 'deshacer', 't-1')], 0);
  assert.equal(L.estadoDe(mesa(e, 'm1')), 'comiendo'); assert.equal(mesa(e, 'm2').items.length, 1);
});
test('un paso que la regla no deja no cambia nada a medias, y lo raro no entra', () => {
  const e = L.estadoDeEjemplo(1e12), antes = structuredClone(e);
  assert.throws(() => L.aplicar(e, paso('x-1', 2, 'confirmarCliente', 'm1')));
  assert.deepEqual(e, antes);
  assert.equal(L.esPaso(paso('x"><b>', 2, 'mandar', 'm1')), false);
  assert.equal(L.esPaso(paso('x-1', 2, 'constructor')), false);
});
