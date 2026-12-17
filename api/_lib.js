// Catálogo, inventario y almacenamiento de Fiera y Flora.
// El inventario vive en Upstash Redis (variables KV_REST_API_URL y KV_REST_API_TOKEN que crea Vercel);
// sin esas variables se usa memoria (solo para pruebas: se reinicia sola).
import crypto from 'node:crypto';

export const CATALOGO = {
  'la-serena-viento-lila':      { nombre: 'La serena · Viento lila',      precio: 159000, img: '/img/serena-satin-puesta.webp' },
  'la-serena-corazon-de-cacao': { nombre: 'La serena · Corazón de cacao', precio: 135000, img: '/img/serena-rib-puesta.webp' },
  'la-libre-rey-de-peonias':    { nombre: 'La libre · Rey de peonías',    precio: 179000, img: '/img/libre-satin-puesta.webp' },
  'la-libre-corazon-valiente':  { nombre: 'La libre · Corazón valiente',  precio: 145000, img: '/img/libre-rib-puesta.webp' },
  'la-guardiana-noche-fucsia':  { nombre: 'La guardiana · Noche fucsia',  precio: 219000, img: '/img/guardiana-satin-puesta.webp' },
  'la-guardiana-ola-de-sol':    { nombre: 'La guardiana · Ola de sol',    precio: 169000, img: '/img/guardiana-rib-puesta.webp' },
};
export const TALLAS = ['S', 'M', 'L', 'XL'];
// Primera producción: 2 S, 2 M, 2 L y 1 XL de cada pijama (claude/inventario-pijamas.md)
export const STOCK_INICIAL = { S: 2, M: 2, L: 2, XL: 1 };
export const ENVIO_BOGOTA = 12000, ENVIO_RESTO = 15000, ENVIO_GRATIS_DESDE = 299000;
// Tarifa para paquetes de 1 o 2 pijamas; desde 3 el pedido siempre pasa de ENVIO_GRATIS_DESDE.
export const RESERVA_MIN = 30; // minutos que se aparta una pijama mientras la clienta paga

export function envio(subtotal, ciudad) {
  // Gratis desde ENVIO_GRATIS_DESDE solo en Bogotá (Carolina, 17 dic); el resto del país siempre paga ENVIO_RESTO
  const c = (ciudad || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  if (c.startsWith('bogota')) return subtotal >= ENVIO_GRATIS_DESDE ? 0 : ENVIO_BOGOTA;
  return ENVIO_RESTO;
}

// ---------- almacenamiento
const URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const mem = globalThis.__ffmem || (globalThis.__ffmem = new Map());
export const persistente = Boolean(URL && TOKEN);

async function redis(cmds) {
  const r = await fetch(URL + '/pipeline', {
    method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error('redis ' + r.status);
  return (await r.json()).map(x => { if (x.error) throw new Error(x.error); return x.result; });
}
// Comandos mínimos que usa la tienda, con la misma lógica en memoria
export async function cmd(...cmds) {
  if (persistente) return redis(cmds);
  return cmds.map(([op, k, ...a]) => {
    switch (op) {
      case 'GET': return mem.has(k) ? String(mem.get(k)) : null;
      case 'SET': if (a[1] === 'NX' && mem.has(k)) return null; mem.set(k, a[0]); return 'OK';
      case 'INCRBY': { const v = Number(mem.get(k) || 0) + Number(a[0]); mem.set(k, v); return v; }
      case 'ZADD': { const z = mem.get(k) || new Map(); z.set(a[1], Number(a[0])); mem.set(k, z); return 1; }
      case 'ZREM': { const z = mem.get(k); if (z) z.delete(a[0]); return 1; }
      case 'ZRANGEBYSCORE': { const z = mem.get(k) || new Map(); return [...z].filter(([, s]) => s >= Number(a[0]) && s <= Number(a[1])).map(([m]) => m); }
      case 'ZREVRANGE': { const z = mem.get(k) || new Map(); return [...z].sort((x, y) => y[1] - x[1]).slice(Number(a[0]), Number(a[1]) + 1).map(([m]) => m); }
      default: throw new Error('cmd ' + op);
    }
  });
}

const sk = (slug, t) => `ff:stock:${slug}:${t}`;
export async function iniciarStock() {
  const c = [];
  for (const s of Object.keys(CATALOGO)) for (const t of TALLAS) c.push(['SET', sk(s, t), String(STOCK_INICIAL[t]), 'NX']);
  await cmd(...c);
}
export async function leerStock() {
  await iniciarStock();
  const keys = []; for (const s of Object.keys(CATALOGO)) for (const t of TALLAS) keys.push([s, t]);
  const v = await cmd(...keys.map(([s, t]) => ['GET', sk(s, t)]));
  const out = {}; keys.forEach(([s, t], i) => { (out[s] ||= {})[t] = Math.max(0, Number(v[i] || 0)); });
  return out;
}
export async function mover(items, signo) {
  // signo -1 aparta, +1 devuelve; si algo no alcanza, deshace todo y devuelve false
  await iniciarStock();
  const res = await cmd(...items.map(i => ['INCRBY', sk(i.slug, i.talla), String(signo * i.cantidad)]));
  if (signo < 0 && res.some(n => Number(n) < 0)) {
    await cmd(...items.map(i => ['INCRBY', sk(i.slug, i.talla), String(i.cantidad)]));
    return false;
  }
  return true;
}
export const guardarPedido = p => cmd(['SET', 'ff:pedido:' + p.id, JSON.stringify(p)], ['ZADD', 'ff:pedidos', String(p.creado), p.id]);
export async function leerPedido(id) { const [v] = await cmd(['GET', 'ff:pedido:' + id]); return v ? JSON.parse(v) : null; }

// ---------- Bold
export const BOLD_API_KEY = process.env.BOLD_API_KEY || '';
const BOLD_SECRET = process.env.BOLD_SECRET_KEY || '';
export const boldListo = Boolean(BOLD_API_KEY && BOLD_SECRET);
export const firma = (id, monto) => crypto.createHash('sha256').update(`${id}${monto}COP${BOLD_SECRET}`).digest('hex');
export function firmaWebhook(raw) {
  // HMAC-SHA256 del cuerpo en Base64, con la llave secreta (vacía en modo de pruebas)
  return crypto.createHmac('sha256', BOLD_SECRET).update(Buffer.from(raw).toString('base64')).digest('hex');
}
export async function estadoBold(id) {
  const r = await fetch('https://payments.api.bold.co/v2/payment-voucher/' + encodeURIComponent(id), {
    headers: { Authorization: 'x-api-key ' + BOLD_API_KEY },
  });
  if (!r.ok) return null;
  return (await r.json()).payment_status || null;
}

// Marca un pedido como pagado o lo cierra y devuelve sus pijamas al inventario
export async function cerrar(p, estado) {
  if (p.estado !== 'pendiente') return p;
  if (estado === 'APPROVED') p.estado = 'pagado';
  else if (['REJECTED', 'FAILED', 'VOIDED', 'VENCIDO'].includes(estado)) { p.estado = estado === 'VENCIDO' ? 'vencido' : 'rechazado'; await mover(p.items, +1); }
  else return p;
  p.cerrado = Date.now();
  await guardarPedido(p);
  if (p.estado === 'pagado') await avisarVenta(p).catch(() => {});
  return p;
}

// ---------- Aviso de cada venta pagada: WhatsApp (CallMeBot) y correo (Resend)
const AVISO_WHATSAPP = process.env.AVISO_WHATSAPP || '+573144733088';
const AVISO_CORREO = process.env.AVISO_CORREO || 'fierayflora@gmail.com';
const pesos = n => '$' + Number(n).toLocaleString('es-CO').replace(/,/g, '.');
export async function avisarVenta(p) {
  // Una sola vez por pedido, aunque Bold y la página de gracias lo confirmen al tiempo
  const [ok] = await cmd(['SET', 'ff:avisado:' + p.id, '1', 'NX']);
  if (!ok) return;
  const c = p.cliente;
  const lineas = p.items.map(i => `${i.cantidad} × ${i.nombre} — talla ${i.talla}`);
  const texto = [
    '🛍️ *Nueva venta en Fiera y Flora*', ...lineas,
    `Total: ${pesos(p.total)} (envío ${p.envio ? pesos(p.envio) : 'gratis'})`,
    `${c.nombre} · ${c.celular} · ${c.correo}`,
    `${c.direccion}${c.detalle ? ', ' + c.detalle : ''} · ${c.ciudad}, ${c.departamento}`,
    c.notas ? 'Notas: ' + c.notas : '', c.novedades ? 'Quiere recibir novedades' : '',
    `Pedido ${p.id} · fierayflora.com/pedidos`,
  ].filter(Boolean).join('\n');
  const tareas = [];
  if (process.env.CALLMEBOT_APIKEY) {
    const u = 'https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(AVISO_WHATSAPP) +
      '&text=' + encodeURIComponent(texto) + '&apikey=' + encodeURIComponent(process.env.CALLMEBOT_APIKEY);
    tareas.push(fetch(u, { signal: AbortSignal.timeout(8000) }));
  }
  if (process.env.RESEND_API_KEY) {
    tareas.push(fetch('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'Fiera y Flora <onboarding@resend.dev>', to: [AVISO_CORREO],
        subject: `Nueva venta: ${pesos(p.total)} · ${c.nombre}`,
        text: texto.replace(/\*/g, ''),
      }),
    }));
  }
  await Promise.allSettled(tareas);
}
// Pedidos sin pagar de hace más de RESERVA_MIN: se consulta Bold y, si no se pagaron, se liberan
export async function barrer() {
  const viejos = (await cmd(['ZRANGEBYSCORE', 'ff:pedidos', '0', String(Date.now() - RESERVA_MIN * 60000)]))[0] || [];
  for (const id of viejos.slice(-40)) {
    const p = await leerPedido(id);
    if (!p || p.estado !== 'pendiente') continue;
    let e = boldListo ? await estadoBold(id).catch(() => null) : null;
    if (e === 'PROCESSING' || e === 'PENDING') continue;
    await cerrar(p, e === 'APPROVED' ? 'APPROVED' : 'VENCIDO');
  }
}

export function json(res, code, obj) { res.statusCode = code; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(obj)); }
export async function cuerpo(req) { const ch = []; for await (const c of req) ch.push(c); return Buffer.concat(ch); }
