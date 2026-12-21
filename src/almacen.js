// Dónde quedan los pasos y cómo se ponen de acuerdo las pantallas.
// - Siempre: en este navegador. Dos ventanas del mismo navegador se ven al instante.
// - En la versión privada de claude.ai, además, en su base compartida: ahí la tablet y la caja
//   pueden ser aparatos distintos. Cada navegador escribe SOLO su propio documento (sus pasos),
//   así ninguno pisa a otro.
import * as L from './logica.js';

const CLAVE = 'illak-restaurante-demo-v2', CLAVE_YO = 'illak-restaurante-demo-yo';
const VENCE = 8 * 3600 * 1000; // al día siguiente la demo empieza fresca
const azar = () => Math.random().toString(36).slice(2, 10);

export function crearAlmacen(alCambiar) {
  const base = Date.now(), pasos = new Map();
  let yo = azar(), n = 0, E, nube = 'no', doc = null, subiendo = false, pendiente = false, enNube = new Set(), listo = false;
  try { yo = localStorage.getItem(CLAVE_YO) || yo; localStorage.setItem(CLAVE_YO, yo); } catch { /* sin almacenamiento */ }

  function sumar(lista) {
    let nuevo = false;
    for (const p of Array.isArray(lista) ? lista : []) if (L.esPaso(p) && !pasos.has(p.id)) { pasos.set(p.id, p); nuevo = true; }
    return nuevo;
  }
  const leer = () => { try { return sumar(JSON.parse(localStorage.getItem(CLAVE) || '[]')); } catch { return false; } };
  // Se guarda la vuelta de ahora y la anterior (para poder deshacer «volver a empezar»).
  function recortar() {
    const inicios = L.enOrden(pasos.values()).filter(p => p.tipo === 'inicio');
    if (inicios.length > 2) { const corte = inicios.at(-2).seq; for (const p of pasos.values()) if (p.seq < corte) pasos.delete(p.id); }
  }
  const guardar = () => { recortar(); try { localStorage.setItem(CLAVE, JSON.stringify([...pasos.values()])); } catch { /* nada */ } };
  const vencido = () => { let u = 0; for (const p of pasos.values()) u = Math.max(u, p.hora); return Date.now() - u > VENCE; };
  const armar = () => { E = vencido() ? L.estadoDeEjemplo(base) : L.estadoDesde([...pasos.values()], base); };
  const crear = (tipo, args) => { let s = 0; for (const p of pasos.values()) s = Math.max(s, p.seq); return { id: `${yo}-${Date.now().toString(36)}${azar().slice(0, 3)}${n++}`, seq: s + 1, hora: Date.now(), tipo, args }; };
  const poner = p => { pasos.set(p.id, p); return p; };

  const mios = () => L.enOrden(pasos.values()).filter(p => p.id.startsWith(yo + '-'));
  async function subir() {
    if (!doc || !listo) return;
    if (subiendo) { pendiente = true; return; }
    subiendo = true;
    try {
      do {
        pendiente = false;
        const ops = mios();
        if (ops.some(p => !enNube.has(p.id))) { await doc.set({ ops }); ops.forEach(p => enNube.add(p.id)); }
      } while (pendiente);
      if (nube !== 'si') { nube = 'si'; alCambiar(); }
    } catch (err) {
      nube = 'error'; alCambiar();
      if (err?.code === 'unavailable' || err?.code === 'resource_exhausted') setTimeout(subir, 4000 + Math.random() * 3000);
    } finally { subiendo = false; }
  }
  async function conectar() {
    if (!window.claude?.use) return;
    nube = 'conectando'; alCambiar();
    const db = await window.claude.use('db').catch(() => null);
    if (!db) { nube = 'no'; alCambiar(); return; }
    const reloj = setTimeout(() => { nube = 'error'; alCambiar(); }, 10000);
    doc = db.doc(`aparatos/${yo}`);
    db.collection('aparatos').onSnapshot(snap => {
      let nuevo = false;
      for (const d of snap.docs) { const ops = d.data()?.ops; if (sumar(ops)) nuevo = true; if (d.id === yo && !snap.metadata.fromCache && !snap.metadata.hasPendingWrites) enNube = new Set((ops || []).map(p => p.id)); }
      if (!snap.metadata.fromCache) { clearTimeout(reloj); const antes = nube; listo = true; nube = 'si'; if (antes !== 'si') alCambiar(); subir(); }
      if (nuevo) { guardar(); armar(); alCambiar(true); }
    }, () => { clearTimeout(reloj); nube = 'error'; doc = null; alCambiar(); });
  }

  leer(); armar();
  addEventListener('storage', ev => { if (ev.key === CLAVE && leer()) { armar(); alCambiar(true); } });
  conectar();

  return {
    get E() { return E; },
    get nube() { return nube; },
    // Hace un paso. Si la regla no lo permite, lanza el motivo y no guarda nada.
    hacer(tipo, ...args) {
      if (leer()) armar(); // lo último de las otras ventanas, antes de tocar nada
      if (!pasos.size || vencido()) { poner(crear('inicio', [base])); armar(); }
      const p = crear(tipo, args), r = L.aplicar(E, p);
      poner(p); E = r.e; guardar(); subir();
      return { res: r.res, id: p.id };
    },
    deshacer(id) { leer(); poner(crear('deshacer', [id])); guardar(); armar(); subir(); },
    reiniciar() { leer(); const p = poner(crear('inicio', [Date.now()])); guardar(); armar(); subir(); return p.id; },
  };
}
