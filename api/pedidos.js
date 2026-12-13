import crypto from 'node:crypto';
import { cmd, leerPedido, barrer, json, persistente } from './_lib.js';
// Lista de pedidos para Luis y Carolina: /pedidos con la clave PEDIDOS_CLAVE
export default async function handler(req, res) {
  const clave = process.env.PEDIDOS_CLAVE || '';
  const dada = String(req.headers['x-clave'] || '');
  if (!clave || dada.length !== clave.length || !crypto.timingSafeEqual(Buffer.from(dada), Buffer.from(clave))) return json(res, 401, { error: 'Clave incorrecta' });
  await barrer();
  const ids = (await cmd(['ZREVRANGE', 'ff:pedidos', '0', '199']))[0] || [];
  const pedidos = []; for (const id of ids) { const p = await leerPedido(id); if (p) pedidos.push(p); }
  json(res, 200, { persistente, pedidos });
}
