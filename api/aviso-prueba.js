import crypto from 'node:crypto';
import { avisarVenta, json } from './_lib.js';
// Botón «Probar aviso» de /pedidos: manda un aviso de venta de ejemplo (WhatsApp y correo)
export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, {});
  const clave = process.env.PEDIDOS_CLAVE || '';
  const dada = String(req.headers['x-clave'] || '');
  if (!clave || dada.length !== clave.length || !crypto.timingSafeEqual(Buffer.from(dada), Buffer.from(clave))) return json(res, 401, { error: 'Clave incorrecta' });
  const p = {
    id: 'PRUEBA-' + Date.now(), total: 174000, envio: 15000,
    items: [{ cantidad: 1, nombre: 'La serena · Viento lila (PRUEBA)', talla: 'M' }],
    cliente: { nombre: 'Venta de prueba', celular: '—', correo: '—', direccion: 'Esto es solo una prueba del aviso', detalle: '', ciudad: 'Bogotá', departamento: 'Bogotá D.C.', notas: '', novedades: false },
  };
  await avisarVenta(p);
  json(res, 200, { ok: true, whatsapp: Boolean(process.env.CALLMEBOT_APIKEY), correo: Boolean(process.env.RESEND_API_KEY) });
}
