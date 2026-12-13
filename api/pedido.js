import { leerPedido, estadoBold, cerrar, boldListo, json } from './_lib.js';
// La página de gracias pregunta aquí; se confirma con Bold, no con lo que diga la dirección
export default async function handler(req, res) {
  const id = String(new URL(req.url, 'http://x').searchParams.get('id') || '').slice(0, 60);
  let p = id && await leerPedido(id);
  if (!p) return json(res, 404, { error: 'No encontramos ese pedido.' });
  if (p.estado === 'pendiente' && boldListo) {
    const e = await estadoBold(id).catch(() => null);
    if (e) p = await cerrar(p, e);
  }
  json(res, 200, { id: p.id, estado: p.estado, total: p.total, items: p.items.map(i => ({ nombre: i.nombre, talla: i.talla, cantidad: i.cantidad })), nombre: p.cliente.nombre.split(' ')[0] });
}
