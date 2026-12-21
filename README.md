# ILLAK Restaurante · demo

Demo para mostrarle a un restaurante cómo trabajaría con ILLAK: el salón con sus mesas, el pedido que toma el mozo, la comanda que sale a cocina, el cobro en caja y el resumen del día.

**Es una demo.** El restaurante («La Sazón»), la carta, los precios y las cuentas son de ejemplo. No se conecta con ILLAK ni con SUNAT: los comprobantes dicen «Comprobante de demo». Lo que se hace se guarda solo en el navegador que la abre, y «Volver a empezar la demo» (en El día) la deja como al principio.

## Lo que se puede hacer

| Pantalla | Quién la usa | Qué hace |
|---|---|---|
| **Salón** | Mozo y dueño | Las mesas con su estado (libre, comiendo, pide la cuenta), cuánto tiempo llevan y cuánto van consumiendo. Tocar una mesa abre su pedido. «Editar mi salón» agrega, quita y renombra mesas y les cambia las sillas. |
| **Pedido de la mesa** | Mozo | Carta por grupos (menú del día, carta, bebidas), cantidades y notas («sin cebolla», «poco ají», «helada»). «Mandar a cocina» manda **solo lo nuevo**; lo que ya salió no se puede cambiar desde aquí. «Pide la cuenta» la pasa a Caja. |
| **Cocina** | Cocina | Las comandas por orden de llegada, con el tiempo de espera en color (verde, ámbar, rojo). «Ya salió» la saca de la lista, con DESHACER. |
| **Caja** | Cajero | Mesas por cobrar (primero las que piden la cuenta), precuenta, dividir en partes iguales sin perder céntimos, EFECTIVO / YAPE / TARJETA con vuelto, y boleta, factura (pide RUC y razón social) o nota de venta. Cobrar libera la mesa. |
| **El día** | Dueño | Lo vendido, cuentas cobradas, promedio por cuenta, lo que está en mesas sin cobrar, cómo pagaron, lo más pedido y cada comprobante. |

En celular el menú queda abajo y el pedido tiene una barra fija con el total y «Mandar a cocina». Respeta el tema claro u oscuro del aparato.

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

- `index.html`: la cáscara (barra, menú, avisos, diálogo).
- `src/logica.js`: todas las reglas, sin pantalla. La plata va en **céntimos enteros**: nunca un `0.1 + 0.2`.
- `src/app.js`: las pantallas. Cada una se dibuja según el `#nombre` de la dirección (`#salon`, `#mesa-m7`, `#cocina`, `#caja`, `#caja-m3`, `#dia`, `#editar`), así el botón «atrás» del celular funciona.
- `src/estilos.css`: colores con variables y `light-dark()` para los dos temas.

## Pruebas

```bash
npm test
```

14 pruebas de las reglas (`test/logica.test.js`), con el `node:test` que trae Node 18 o más nuevo:

- la comanda lleva solo lo nuevo, y mandar dos veces no duplica;
- lo que ya salió a cocina no se cambia;
- no se cobra lo que no salió a cocina, ni con efectivo que no alcanza;
- la factura pide RUC y razón social;
- partir la cuenta no pierde céntimos;
- una mesa con pedido no se puede quitar;
- el día suma lo mismo que las ventas.

## Lo que falta para que sea ILLAK de verdad

- Guardar en el servidor de ILLAK (hoy todo vive en el navegador) y que mozo, cocina y caja se vean entre aparatos.
- Emitir la boleta o factura real por el mismo camino que ILLAK ya usa con SUNAT.
- El IGV de restaurantes: está pendiente de decidir y por eso la demo muestra solo totales.
- Imprimir la comanda y la precuenta en la ticketera.
- Descontar insumos del inventario (receta por plato).
