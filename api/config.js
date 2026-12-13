import { boldListo, persistente, json } from './_lib.js';
// abierta: la bolsa se muestra a todo el mundo (TIENDA_ABIERTA=si); si no, solo con ?tienda=prueba
export default function handler(req, res) {
  json(res, 200, { abierta: process.env.TIENDA_ABIERTA === 'si' && boldListo, pagos: boldListo, inventario: persistente });
}
