# ILLAK Restaurante · demo

Demo para mostrarle a un restaurante cómo trabajaría con ILLAK, de la mesa a la boleta. **Cada aparato abre su propio perfil y ve solo lo suyo.**

**Es una demo.** El restaurante («La Sazón»), la carta, los precios y las cuentas son de ejemplo. No se conecta con ILLAK ni con SUNAT: los comprobantes dicen «Comprobante de demo».

## Los perfiles

| Perfil | Dirección | Qué hace | Qué no hace |
|---|---|---|---|
| **Tablet de pedidos** | `#tablet` | La comparten los mozos. Mesas, para llevar y delivery; el menú pide elegir entrada y segundo; notas; manda a cocina solo lo nuevo; pide la cuenta (con qué paga, entre cuántos, boleta o factura); cambia o junta mesas; confirma lo que piden desde el celular. | No cobra, no ve lo vendido, no quita lo ya mandado |
| **Caja** | `#caja` | Ahí salen la comanda y la precuenta (Papeles). Cobra todo junto, en partes iguales, cada uno lo suyo u otro monto, mezclando EFECTIVO, YAPE y TARJETA. Quita un plato ya mandado, con motivo. Marca lo que se acabó. | No ve el resumen del dueño |
| **Dueño** | `#dueno` | Lo vendido, lo que falta cobrar, lo que se quitó y por qué; la carta con sus precios; las mesas. | |
| **Cocina** | `#cocina` | Opcional, solo si hay pantalla: qué preparar y cuánto espera; avisa a la tablet cuando está listo. | |
| **Celular del cliente** | `#cliente` | El código QR de la mesa: ve la carta, pide, llama al mozo o pide la cuenta. | Nada va a cocina sin que el mozo confirme |

Los perfiles de la demo no piden clave: se cambian con «Cambiar perfil».

## ¿Se ven entre aparatos?

- **Dos ventanas del mismo navegador:** sí, al instante. «Ver la tablet y la caja lado a lado» lo muestra en una sola compu.
- **Aparatos distintos (tablet y compu):** esta versión pública **no**, porque son archivos sin servidor. Sí en la versión privada de claude.ai, que tiene una base compartida, abierta en los dos aparatos con la misma cuenta.

## Imprimir

En la versión pública, Caja → Papeles → «Imprime solo» hace que esa compu imprima cada comanda y precuenta que llega. Chrome muestra su ventana de impresión, salvo que se abra con `--kiosk-printing`.

## Abrirla

No necesita instalar nada: son archivos estáticos (HTML, CSS y JavaScript sin compilar).

```bash
npm run dev          # o: python3 -m http.server 5180
# abrir http://localhost:5180
```

Tiene que abrirse desde un servidor (aunque sea el de arriba), no con doble clic al `index.html`: el navegador no carga los módulos desde `file://`.

### Publicarla con GitHub Pages

En el repositorio: **Settings → Pages → Build and deployment → Deploy from a branch → `main` / `(root)`**. A los minutos queda en `https://jhamops.github.io/illak-restaurante-demo/`.

## Cómo está hecha

- `src/logica.js`: las reglas, sin pantalla. La plata va en céntimos enteros.
- `src/almacen.js`: guarda los **pasos** («agregar lomo a la mesa 2»), no el estado, y lo vuelve a armar repitiéndolos en orden. Por eso dos aparatos trabajan a la vez sin pisarse y DESHACER quita un solo paso. A las 8 horas sin uso, la demo empieza de nuevo.
- `src/app.js`: las pantallas y los perfiles.
- `src/estilos.css`: tema claro y oscuro, celular, tablet y compu.

## Pruebas

`npm test` corre 20 pruebas de las reglas y de los pasos (dos cajas cobrando la misma mesa, pasos que llegan desordenados, deshacer sin tocar lo de los demás).

## Lo que falta para que sea ILLAK de verdad

- Usuarios con clave para cada perfil y los datos en el servidor de ILLAK.
- Emitir la boleta o factura real por el camino que ILLAK ya usa con SUNAT.
- El IGV de restaurantes: está pendiente de decidir; la demo muestra solo totales.
- Descontar insumos del inventario (receta por plato).
