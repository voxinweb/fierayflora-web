/* Bolsa de compras de Fiera y Flora. Se activa con /api/config (abierta) o, para probar, con ?tienda=prueba */
(function () {
  var q = new URLSearchParams(location.search);
  try {
    if (q.get('tienda') === 'prueba') localStorage.setItem('ff-tienda', '1');
    if (q.get('tienda') === 'no') localStorage.removeItem('ff-tienda');
  } catch (e) {}
  var prueba = false; try { prueba = localStorage.getItem('ff-tienda') === '1'; } catch (e) {}
  var CAT = window.FF_CATALOGO || {};
  var fmt = function (n) { return '$' + Number(n).toLocaleString('es-CO').replace(/,/g, '.'); };
  var T = { bolsa: [], stock: null, activa: false };
  function leer() { try { T.bolsa = JSON.parse(localStorage.getItem('ff-bolsa') || '[]').filter(function (i) { return CAT[i.slug]; }); } catch (e) { T.bolsa = []; } }
  function guardar() { try { localStorage.setItem('ff-bolsa', JSON.stringify(T.bolsa)); } catch (e) {} pintarContador(); pintarPanel(); }
  function cuenta() { return T.bolsa.reduce(function (s, i) { return s + i.cantidad; }, 0); }
  function subtotal() { return T.bolsa.reduce(function (s, i) { return s + CAT[i.slug].precio * i.cantidad; }, 0); }
  function disponible(slug, talla) { return T.stock && T.stock[slug] ? T.stock[slug][talla] : 9; }
  function enBolsa(slug, talla) { var x = T.bolsa.filter(function (i) { return i.slug === slug && i.talla === talla; })[0]; return x ? x.cantidad : 0; }
  window.FFTienda = T;

  T.agregar = function (slug, talla) {
    if (enBolsa(slug, talla) >= disponible(slug, talla)) { aviso('Ya tienes en tu bolsa todas las que quedan de esa talla.'); return; }
    var x = T.bolsa.filter(function (i) { return i.slug === slug && i.talla === talla; })[0];
    if (x) x.cantidad++; else T.bolsa.push({ slug: slug, talla: talla, cantidad: 1 });
    guardar(); abrir();
  };
  function aviso(t) { var d = document.createElement('div'); d.className = 'aviso'; d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 5000); }

  // ---------- panel de la bolsa
  var panel;
  function crearPanel() {
    panel = document.createElement('div'); panel.className = 'ff-bolsa'; panel.setAttribute('aria-hidden', 'true');
    panel.innerHTML = '<div class="ff-bolsa-fondo" data-cerrar></div><aside role="dialog" aria-label="Tu bolsa"><header><h2>Tu bolsa</h2><button type="button" aria-label="Cerrar la bolsa" data-cerrar>×</button></header><div class="ff-bolsa-lista"></div><footer></footer></aside>';
    document.body.appendChild(panel);
    panel.addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-cerrar')) return cerrarPanel();
      var b = e.target.closest('[data-mas],[data-menos],[data-quitar]'); if (!b) return;
      var i = T.bolsa[Number(b.getAttribute('data-i'))]; if (!i) return;
      if (b.hasAttribute('data-mas')) { if (i.cantidad >= disponible(i.slug, i.talla)) return aviso('No quedan más de esa talla.'); i.cantidad++; }
      if (b.hasAttribute('data-menos')) i.cantidad--;
      if (b.hasAttribute('data-quitar') || i.cantidad < 1) T.bolsa.splice(Number(b.getAttribute('data-i')), 1);
      guardar();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrarPanel(); });
  }
  function abrir() { pintarPanel(); panel.classList.add('abierta'); panel.setAttribute('aria-hidden', 'false'); }
  function cerrarPanel() { panel.classList.remove('abierta'); panel.setAttribute('aria-hidden', 'true'); }
  function pintarPanel() {
    if (!panel) return;
    var lista = panel.querySelector('.ff-bolsa-lista'), pie = panel.querySelector('footer');
    if (!T.bolsa.length) { lista.innerHTML = '<p class="ff-vacia">Tu bolsa está vacía.<br><a href="/#pijamas">Ver las pijamas</a></p>'; pie.innerHTML = ''; return; }
    lista.innerHTML = T.bolsa.map(function (i, n) {
      var p = CAT[i.slug];
      return '<div class="ff-item"><img src="' + p.img + '" alt=""><div><a href="/pijamas/' + i.slug + '">' + p.nombre + '</a><span>Talla ' + i.talla + ' · ' + fmt(p.precio) + '</span><span class="ff-incluye">Incluye cubreojos y bamba de regalo.</span>' +
        '<div class="ff-cant"><button type="button" data-menos data-i="' + n + '" aria-label="Quitar una">−</button><b>' + i.cantidad + '</b><button type="button" data-mas data-i="' + n + '" aria-label="Agregar una">+</button><button type="button" class="ff-quitar" data-quitar data-i="' + n + '">Quitar</button></div></div></div>';
    }).join('');
    var s = subtotal(), falta = 299000 - s;
    pie.innerHTML = '<p class="ff-nota">' + (falta > 0 ? 'Te faltan ' + fmt(falta) + ' para el envío gratis en Bogotá' : '¡Envío gratis si es en Bogotá!') + '</p>' +
      '<div class="ff-sub"><span>Subtotal</span><b>' + fmt(s) + '</b></div><a class="ff-pagar" href="/pagar">Ir a pagar</a><p class="ff-medios">Tarjeta, PSE y Nequi</p>';
  }
  function pintarContador() { document.querySelectorAll('[data-ff-contador]').forEach(function (e) { e.textContent = cuenta(); e.hidden = !cuenta(); }); }

  // ---------- botón de la bolsa en los encabezados
  var ICONO = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M5 8h14l-1 13H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>';
  function ponerBotones() {
    document.querySelectorAll('header').forEach(function (h) {
      if (h.closest('.menu-panel') || h.querySelector('[data-ff-bolsa]')) return;
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-ff-bolsa', ''); b.className = 'ff-boton-bolsa'; b.setAttribute('aria-label', 'Tu bolsa');
      b.innerHTML = ICONO + '<span class="ff-contador" data-ff-contador hidden>0</span>';
      b.addEventListener('click', abrir);
      var ig = h.querySelector('a[href*="ig.me"]');
      if (ig) ig.parentNode.insertBefore(b, ig); else h.appendChild(b);
    });
  }

  // ---------- página de producto: tallas con existencias reales y botón de agregar
  function pintarTallas() {
    var P = window.PRODUCTO; if (!P || !T.stock) return;
    document.querySelectorAll('[role=group][aria-label=Talla] button').forEach(function (b) {
      var t = b.children[0].textContent.trim(), n = disponible(P.slug, t), s = b.children[1];
      if (!s) return;
      s.textContent = n <= 0 ? 'agotada' : n === 1 ? 'la última' : 'disponible';
      b.disabled = n <= 0; b.setAttribute('data-ff-n', n);
    });
    colorTallas();
    // si la talla marcada se agotó, se marca la primera que quede
    document.querySelectorAll('[role=group][aria-label=Talla]').forEach(function (g) {
      var on = g.querySelector('[aria-pressed=true]');
      if (on && on.disabled) { var libre = g.querySelector('button:not([disabled])'); if (libre) libre.click(); }
    });
  }
  // el color del texto de cada talla (agotada / disponible) se repinta al marcar otra talla
  function colorTallas() {
    document.querySelectorAll('[role=group][aria-label=Talla]').forEach(function (g) {
      if (!g.ffColor) { g.ffColor = true; g.addEventListener('click', function () { setTimeout(colorTallas, 0); }); }
      g.querySelectorAll('button').forEach(function (b) {
        var s = b.children[1], n = +b.getAttribute('data-ff-n'); if (!s || !b.hasAttribute('data-ff-n')) return;
        var on = b.getAttribute('aria-pressed') === 'true';
        s.style.color = on ? '#FFFFFF' : n <= 0 ? '#6E5A64' : n === 1 ? '#C93279' : '#5E4B55';
        s.style.fontWeight = !on && n === 1 ? '500' : '';
        b.style.opacity = n <= 0 ? '0.55' : ''; b.style.cursor = n <= 0 ? 'not-allowed' : '';
      });
    });
  }
  function pintarBotonesCompra() {
    document.querySelectorAll('div').forEach(function (d) { if (d.children.length === 0 && /Pide por Instagram/.test(d.textContent)) d.textContent = d.textContent.replace('Pide por Instagram o por correo', 'Paga con tarjeta, PSE o Nequi').replace('Pide por Instagram', 'Tarjeta, PSE o Nequi'); });
    document.querySelectorAll('header a[href*="ig.me"]').forEach(function (a) { if (/Pide por Instagram/.test(a.textContent)) a.lastChild.textContent = 'Escríbenos'; });
    var P = window.PRODUCTO; if (!P) return;
    document.querySelectorAll('[data-pedir]').forEach(function (b) {
      b.textContent = b.textContent.indexOf('·') > -1 ? 'Agregar a la bolsa · ' + P.precio : 'Agregar a la bolsa';
    });
    document.querySelectorAll('div').forEach(function (d) { if (d.children.length === 0 && /Pide por Instagram/.test(d.textContent)) d.textContent = d.textContent.replace('Pide por Instagram o por correo', 'Paga con tarjeta, PSE o Nequi').replace('Pide por Instagram', 'Tarjeta, PSE o Nequi'); });
    document.querySelectorAll('[data-nota-pedido]').forEach(function (p) { p.textContent = 'Paga con tarjeta, PSE o Nequi. Envío gratis en Bogotá desde $299.000.'; });
  }

  T.cargarStock = function () {
    return fetch('/api/stock', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (s) { if (s) { T.stock = s; pintarTallas(); } return s; }).catch(function () { return null; });
  };
  T.vaciar = function () { T.bolsa = []; guardar(); };
  T.leer = function () { leer(); return T.bolsa; };
  T.fmt = fmt; T.subtotal = subtotal; T.aviso = aviso;

  function activar() {
    T.activa = true; document.documentElement.classList.add('ff-tienda');
    leer(); crearPanel(); ponerBotones(); pintarContador(); pintarBotonesCompra(); T.cargarStock();
    if (q.get('bolsa') === 'abrir') abrir();
    document.dispatchEvent(new CustomEvent('ff-tienda-activa'));
  }
  function iniciar() {
    // La bolsa está siempre activa: se compra solo por aquí
    T.config = fetch('/api/config', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });
    activar();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
