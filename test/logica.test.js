import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logica.js';

const mesa = (e, n) => e.mesas.find(m => m.nombre === String(n));

test('la plata va en céntimos y se escribe en soles', () => {
  assert.equal(L.soles(7450), 'S/ 74.50');
  assert.equal(L.soles(123456), 'S/ 1,234.56');
  assert.equal(L.leerSoles('100'), 10000);
  assert.equal(L.leerSoles('12,5'), 1250);
  assert.equal(L.leerSoles('S/ 20.10'), 2010);
  assert.equal(L.leerSoles(''), null, 'vacío no es cero');
  assert.equal(L.leerSoles('abc'), null);
});

test('agregar abre la mesa y junta el mismo plato sin nota', () => {
  const e = L.estadoVacio();
  L.agregar(e, 'm2', 'lomo', 1000);
  L.agregar(e, 'm2', 'lomo', 2000);
  const m = mesa(e, 2);
  assert.equal(m.items.length, 1);
  assert.equal(m.items[0].cant, 2);
  assert.equal(m.abiertaEn, 1000);
  assert.equal(L.estadoDe(m), 'comiendo');
  assert.equal(L.totalDe(m.items), 6000);
});

test('la comanda lleva solo lo nuevo y mandar dos veces no duplica', () => {
  const e = L.estadoVacio();
  L.agregar(e, 'm1', 'menu');
  const c1 = L.mandarACocina(e, 'm1');
  assert.equal(c1.items.length, 1);
  assert.equal(L.mandarACocina(e, 'm1'), null);
  L.agregar(e, 'm1', 'inca');
  const c2 = L.mandarACocina(e, 'm1');
  assert.deepEqual(c2.items.map(i => i.prod), ['inca']);
  assert.equal(e.comandas.length, 2);
  assert.equal(c2.numero, c1.numero + 1);
});

test('lo que ya salió a cocina no se cambia desde el pedido', () => {
  const e = L.estadoVacio();
  L.agregar(e, 'm1', 'menu');
  L.mandarACocina(e, 'm1');
  const it = mesa(e, 1).items[0];
  L.cambiarCantidad(e, 'm1', it.id, -1);
  L.alternarNota(e, 'm1', it.id, 'Sin sal');
  assert.equal(it.cant, 1);
  assert.equal(it.nota, '');
});

test('quitar el último plato nuevo deja la mesa libre', () => {
  const e = L.estadoVacio();
  L.agregar(e, 'm4', 'agua');
  L.cambiarCantidad(e, 'm4', mesa(e, 4).items[0].id, -1);
  assert.equal(L.estadoDe(mesa(e, 4)), 'libre');
  assert.equal(mesa(e, 4).abiertaEn, null);
});

test('las notas se prenden y se apagan', () => {
  const e = L.estadoVacio();
  L.agregar(e, 'm1', 'aji');
  const id = mesa(e, 1).items[0].id;
  L.alternarNota(e, 'm1', id, 'Poco ají');
  L.alternarNota(e, 'm1', id, 'Sin sal');
  assert.equal(mesa(e, 1).items[0].nota, 'Poco ají · Sin sal');
  L.alternarNota(e, 'm1', id, 'Poco ají');
  assert.equal(mesa(e, 1).items[0].nota, 'Sin sal');
});

test('no se cobra lo que no salió a cocina ni con efectivo que no alcanza', () => {
  const e = L.estadoVacio();
  L.agregar(e, 'm1', 'ceviche');
  const base = { medio: 'EFECTIVO', recibe: 5000, comprobante: 'boleta' };
  assert.match(L.faltaParaCobrar(mesa(e, 1), base), /cocina/);
  L.mandarACocina(e, 'm1');
  assert.match(L.faltaParaCobrar(mesa(e, 1), { ...base, recibe: 3000 }), /no alcanza/);
  assert.match(L.faltaParaCobrar(mesa(e, 1), { ...base, recibe: null }), /no alcanza/);
  assert.equal(L.faltaParaCobrar(mesa(e, 1), base), '');
  assert.equal(L.faltaParaCobrar(mesa(e, 1), { medio: 'YAPE', comprobante: 'boleta' }), '');
});

test('la factura pide RUC y razón social', () => {
  const e = L.estadoVacio();
  L.agregar(e, 'm1', 'lomo');
  L.mandarACocina(e, 'm1');
  const d = { medio: 'TARJETA', comprobante: 'factura' };
  assert.match(L.faltaParaCobrar(mesa(e, 1), { ...d, documento: '12345678' }), /RUC/);
  assert.match(L.faltaParaCobrar(mesa(e, 1), { ...d, documento: '20123456789' }), /razón social/);
  assert.equal(L.faltaParaCobrar(mesa(e, 1), { ...d, documento: '20123456789', razonSocial: 'Empresa SAC' }), '');
});

test('cobrar guarda la venta con su número, libera la mesa y despeja su cocina', () => {
  const e = L.estadoVacio();
  L.agregar(e, 'm3', 'menu'); L.agregar(e, 'm3', 'menu'); L.agregar(e, 'm3', 'chicha');
  L.mandarACocina(e, 'm3');
  L.pedirCuenta(e, 'm3');
  assert.equal(L.estadoDe(mesa(e, 3)), 'cuenta');
  const v = L.cobrar(e, 'm3', { medio: 'EFECTIVO', recibe: 5000, comprobante: 'boleta' });
  assert.equal(v.total, 3450);
  assert.equal(L.vuelto(v.total, v.recibe), 1550);
  assert.equal(v.numero, 'B001-000001');
  assert.equal(L.estadoDe(mesa(e, 3)), 'libre');
  assert.ok(e.comandas.every(c => c.listo));
  const v2 = (L.agregar(e, 'm3', 'agua'), L.mandarACocina(e, 'm3'), L.cobrar(e, 'm3', { medio: 'YAPE', comprobante: 'boleta' }));
  assert.equal(v2.numero, 'B001-000002');
});

test('pedir más después de pedir la cuenta vuelve la mesa a «comiendo»', () => {
  const e = L.estadoVacio();
  L.agregar(e, 'm1', 'menu'); L.mandarACocina(e, 'm1'); L.pedirCuenta(e, 'm1');
  L.agregar(e, 'm1', 'inca');
  assert.equal(L.estadoDe(mesa(e, 1)), 'comiendo');
});

test('partir la cuenta no pierde ni inventa céntimos', () => {
  assert.deepEqual(L.partes(10000, 3), [3334, 3333, 3333]);
  assert.equal(L.partes(7450, 4).reduce((a, b) => a + b), 7450);
  assert.deepEqual(L.partes(500, 0), [500]);
});

test('montos rápidos: el exacto y los billetes redondos siguientes', () => {
  assert.deepEqual(L.montosRapidos(7450), [7450, 8000, 10000, 20000]);
  assert.deepEqual(L.montosRapidos(5000)[0], 5000);
});

test('el día suma lo cobrado y cuenta los platos', () => {
  const e = L.estadoDeEjemplo(1_000_000_000);
  const r = L.resumenDelDia(e);
  assert.equal(r.total, e.ventas.reduce((s, v) => s + v.total, 0));
  assert.equal(r.porMedio.reduce((s, x) => s + x.total, 0), r.total);
  assert.ok(r.masPedidos[0].cant >= r.masPedidos.at(-1).cant);
  assert.ok(r.enMesas > 0);
});

test('editar el salón protege las mesas con pedido y los nombres repetidos', () => {
  const e = L.estadoVacio();
  L.agregarMesa(e);
  assert.equal(e.mesas.at(-1).nombre, '13');
  L.agregar(e, 'm1', 'menu');
  assert.throws(() => L.quitarMesa(e, 'm1'), /tiene un pedido/);
  assert.throws(() => L.renombrarMesa(e, 'm2', '3'), /Ya hay/);
  L.renombrarMesa(e, 'm2', 'Terraza 1');
  assert.equal(e.mesas[1].nombre, 'Terraza 1');
  L.quitarMesa(e, 'm2');
  assert.equal(e.mesas.length, 12);
});
