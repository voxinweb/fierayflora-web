/* Píxel de Meta de Fiera y Flora (conjunto de datos "Fiera y Flora - Tienda web").
   Eventos: PageView en todas las páginas, ViewContent en cada pijama, AddToCart al agregar a la bolsa,
   InitiateCheckout en /pagar, Contact al tocar WhatsApp y Purchase en /gracias cuando Bold confirma el pago. */
(function () {
  var PIXEL = '914034325106686';
  !function (f, b, e, v, n, t, s) {
    if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = []; t = b.createElement(e); t.async = !0;
    t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
  }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', PIXEL);
  fbq('track', 'PageView');

  var CAT = function () { return window.FF_CATALOGO || {}; };
  var ruta = location.pathname.replace(/\.html$/, '').replace(/\/$/, '');
  function bolsa() { try { return JSON.parse(localStorage.getItem('ff-bolsa') || '[]'); } catch (e) { return []; } }
  function datosBolsa(items) {
    var c = CAT(), valor = 0, ids = [], n = 0;
    items.forEach(function (i) { var p = c[i.slug]; if (!p) return; valor += p.precio * i.cantidad; n += i.cantidad; if (ids.indexOf(i.slug) < 0) ids.push(i.slug); });
    return { value: valor, currency: 'COP', content_ids: ids, content_type: 'product', num_items: n };
  }
  function listo(fn) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn); else fn(); }

  // Tocar un botón de WhatsApp (sin datos personales)
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[data-wa]'); if (!a) return;
    fbq('track', 'Contact', { content_name: (window.PRODUCTO && window.PRODUCTO.nombre) || document.title });
  }, true);

  listo(function () {
    // Ver una pijama
    if (window.PRODUCTO && window.PRODUCTO.slug) {
      var p = CAT()[window.PRODUCTO.slug];
      fbq('track', 'ViewContent', { content_ids: [window.PRODUCTO.slug], content_name: window.PRODUCTO.nombre, content_type: 'product', value: p ? p.precio : 0, currency: 'COP' });
    }

    // Agregar a la bolsa: se envuelve la función de la tienda cuando ya existe
    var intentos = 0;
    (function envolver() {
      var T = window.FFTienda;
      if (!T || !T.agregar) { if (++intentos < 40) setTimeout(envolver, 250); return; }
      if (T.agregar.__pixel) return;
      var original = T.agregar;
      T.agregar = function (slug, talla) {
        var antes = bolsa().reduce(function (s, i) { return s + i.cantidad; }, 0);
        var r = original.apply(this, arguments);
        var despues = bolsa().reduce(function (s, i) { return s + i.cantidad; }, 0);
        if (despues > antes) {
          var p = CAT()[slug];
          fbq('track', 'AddToCart', { content_ids: [slug], content_name: p ? p.nombre : slug, content_type: 'product', value: p ? p.precio : 0, currency: 'COP' });
        }
        return r;
      };
      T.agregar.__pixel = true;
    })();

    // Empezar el pago
    if (ruta === '/pagar') {
      var b = bolsa();
      if (b.length) fbq('track', 'InitiateCheckout', datosBolsa(b));
    }

    // Compra confirmada por Bold (una sola vez por pedido)
    if (ruta === '/gracias') {
      var q = new URLSearchParams(location.search), id = q.get('bold-order-id');
      try { id = id || localStorage.getItem('ff-ultimo-pedido'); } catch (e) {}
      if (!id) return;
      var marca = 'ff-pixel-compra-' + id;
      try { if (localStorage.getItem(marca)) return; } catch (e) {}
      var n = 0;
      (function revisar() {
        fetch('/api/pedido?id=' + encodeURIComponent(id), { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (p) {
          if (p.estado === 'pagado') {
            var c = CAT(), ids = [], items = 0;
            (p.items || []).forEach(function (i) {
              items += i.cantidad;
              Object.keys(c).forEach(function (s) { if (c[s].nombre === i.nombre && ids.indexOf(s) < 0) ids.push(s); });
            });
            fbq('track', 'Purchase', { value: Number(p.total) || 0, currency: 'COP', content_ids: ids, content_type: 'product', num_items: items }, { eventID: 'compra-' + id });
            try { localStorage.setItem(marca, '1'); } catch (e) {}
            return;
          }
          if (p.estado === 'pendiente' && ++n < 20) setTimeout(revisar, 3000);
        }).catch(function () { if (++n < 20) setTimeout(revisar, 3000); });
      })();
    }
  });
})();
