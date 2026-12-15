import crypto from 'node:crypto';
import { CATALOGO, TALLAS, envio, mover, guardarPedido, leerPedido, estadoBold, cerrar, barrer, firma, boldListo, BOLD_API_KEY, json, cuerpo } from './_lib.js';

const limpio = (v, n = 120) => String(v || '').replace(/[<>]/g, '').trim().slice(0, n);

export default async function handler(req, res) {
  if (req.method !== 'POST') return json(res, 405, { error: 'Método no permitido' });
  if (!boldListo) return json(res, 503, { error: 'Los pagos todavía no están activos.' });
  let d; try { d = JSON.parse((await cuerpo(req)).toString('utf8')); } catch { return json(res, 400, { error: 'Pedido inválido' }); }

  // Productos: precio y existencias salen del servidor, nunca del navegador
  const items = [];
  for (const i of (d.items || []).slice(0, 20)) {
    const prod = CATALOGO[i.slug]; const cantidad = Math.floor(Number(i.cantidad));
    if (!prod || !TALLAS.includes(i.talla) || !(cantidad >= 1 && cantidad <= 3)) return json(res, 400, { error: 'Hay un producto que no reconocemos en la bolsa.' });
    const ya = items.find(x => x.slug === i.slug && x.talla === i.talla);
    if (ya) ya.cantidad += cantidad; else items.push({ slug: i.slug, talla: i.talla, cantidad, nombre: prod.nombre, precio: prod.precio });
  }
  if (!items.length) return json(res, 400, { error: 'Tu bolsa está vacía.' });

  const c = d.cliente || {};
  const cliente = {
    nombre: limpio(c.nombre, 80), correo: limpio(c.correo, 100), celular: limpio(c.celular, 20).replace(/[^\d+]/g, ''),
    documento: limpio(c.documento, 20).replace(/[^\dA-Za-z]/g, ''), tipoDoc: ['CC', 'CE', 'PP', 'NIT'].includes(c.tipoDoc) ? c.tipoDoc : 'CC',
    direccion: limpio(c.direccion, 140), detalle: limpio(c.detalle, 100), ciudad: limpio(c.ciudad, 60), departamento: limpio(c.departamento, 60),
    notas: limpio(c.notas, 300),
    novedades: c.novedades === true,
  };
  if (!cliente.nombre || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cliente.correo) || cliente.celular.length < 7 || !cliente.direccion || !cliente.ciudad || !cliente.departamento)
    return json(res, 400, { error: 'Revisa tus datos de envío: falta alguno.' });
  if (!d.acepta) return json(res, 400, { error: 'Para seguir, acepta los términos y el tratamiento de datos.' });

  await barrer();
  // Si la clienta cerró el pago anterior sin pagar, ese pedido se libera para que no se aparte dos veces
  const ant = typeof d.anterior === 'string' && /^FF-\d{8}-[0-9A-F]{6}$/.test(d.anterior) ? await leerPedido(d.anterior) : null;
  if (ant && ant.estado === 'pendiente' && ant.cliente.correo === cliente.correo) {
    const e = await estadoBold(ant.id).catch(() => null);
    if (e === 'APPROVED') { await cerrar(ant, 'APPROVED'); return json(res, 409, { error: 'Ese pedido ya quedó pagado (' + ant.id + '). Revisa tu correo.', pagado: ant.id }); }
    if (e !== 'PROCESSING' && e !== 'PENDING') await cerrar(ant, 'VENCIDO');
  }
  if (!(await mover(items, -1))) return json(res, 409, { error: 'Una de las tallas de tu bolsa se acaba de agotar. Revisa tu bolsa.' });

  const subtotal = items.reduce((s, i) => s + i.precio * i.cantidad, 0);
  const costoEnvio = envio(subtotal, cliente.ciudad);
  const total = subtotal + costoEnvio;
  const hoy = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
  const id = `FF-${hoy}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const pedido = { id, creado: Date.now(), estado: 'pendiente', items, subtotal, envio: costoEnvio, total, cliente };
  await guardarPedido(pedido);

  const origen = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
  json(res, 200, {
    orderId: id, amount: String(total), currency: 'COP', apiKey: BOLD_API_KEY, integritySignature: firma(id, total),
    description: items.map(i => `${i.nombre} ${i.talla}`).join(', ').slice(0, 100),
    redirectionUrl: `${origen}/gracias`, originUrl: `${origen}/pagar`,
    customerData: JSON.stringify({ email: cliente.correo, fullName: cliente.nombre, phone: cliente.celular.replace(/^\+?57/, ''), dialCode: '+57', documentNumber: cliente.documento, documentType: cliente.tipoDoc }),
    billingAddress: JSON.stringify({ address: cliente.direccion, city: cliente.ciudad, state: cliente.departamento, country: 'CO' }),
    total, subtotal, envio: costoEnvio,
  });
}
