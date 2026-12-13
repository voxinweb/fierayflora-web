import { leerStock, barrer, json } from './_lib.js';
export default async function handler(req, res) {
  try { await barrer(); json(res, 200, await leerStock()); }
  catch (e) { json(res, 500, { error: 'No pudimos leer el inventario' }); }
}
