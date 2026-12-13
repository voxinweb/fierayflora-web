import crypto from 'node:crypto';
import { leerPedido, cerrar, firmaWebhook, json, cuerpo } from './_lib.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, {});
  const raw = await cuerpo(req);
  const firma = String(req.headers['x-bold-signature'] || '');
  const esperada = firmaWebhook(raw);
  if (firma.length !== esperada.length || !crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) return json(res, 401, { error: 'firma' });
  let ev; try { ev = JSON.parse(raw.toString('utf8')); } catch { return json(res, 400, {}); }
  const id = ev?.data?.metadata?.reference;
  const p = id && await leerPedido(id);
  if (p) {
    if (ev.type === 'SALE_APPROVED') await cerrar(p, 'APPROVED');
    else if (ev.type === 'SALE_REJECTED') await cerrar(p, 'REJECTED');
  }
  json(res, 200, { ok: true });
}
