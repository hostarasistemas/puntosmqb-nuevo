let usuarioActual = null;
let messageTimeout;
let _unsubscribeUsuario = null;   // listener en tiempo real de Firestore
let _puntosAnteriores  = null;    // para detectar si subieron o bajaron

// ── Sistema offline ────────────────────────────────────────
function mostrarBannerOffline() {
    const b = document.getElementById('offlineBanner');
    if (b) b.classList.add('show');
}
function ocultarBannerOffline() {
    const b = document.getElementById('offlineBanner');
    if (b) b.classList.remove('show');
}

window.addEventListener('online',  () => {
    ocultarBannerOffline();
    // Si hay sesión activa, reconectamos el listener de Firebase
    if (usuarioActual?.tarjeta) iniciarListenerUsuario(usuarioActual.tarjeta);
});
window.addEventListener('offline', () => mostrarBannerOffline());

// ── Sistema de Avisos Integrado ──
function showInlineMessage(message, type = 'error') {
    const msgDiv = document.getElementById('loginMessage');
    if (!msgDiv) return;
    
    // Limpiamos clases anteriores y el timeout
    msgDiv.classList.remove('hidden', 'bg-rose-500/10', 'border-rose-500/30', 'text-rose-400', 'bg-amber-500/10', 'border-amber-500/30', 'text-amber-400', 'bg-emerald-500/10', 'border-emerald-500/30', 'text-emerald-400');
    clearTimeout(messageTimeout);
    
    // Asignamos colores según el tipo de aviso
    if (type === 'error') {
        msgDiv.classList.add('bg-rose-500/10', 'border-rose-500/30', 'text-rose-400');
    } else if (type === 'warn') {
        msgDiv.classList.add('bg-amber-500/10', 'border-amber-500/30', 'text-amber-400');
    } else if (type === 'success') {
        msgDiv.classList.add('bg-emerald-500/10', 'border-emerald-500/30', 'text-emerald-400');
    }
    
    msgDiv.textContent = message;
    
    // Lo ocultamos a los 4 segundos
    messageTimeout = setTimeout(() => {
        msgDiv.classList.add('hidden');
    }, 4000);
}

// ── Sistema de animación premium de puntos ─────────────────

// Canvas de partículas — se crea una sola vez y se reutiliza
let _particleCanvas   = null;
let _particleCtx      = null;
let _particleFrame    = null;
let _contadorTimer    = null;

function _setupParticleCanvas() {
    if (_particleCanvas) return;
    const card = document.getElementById('card');
    if (!card) return;
    _particleCanvas = document.createElement('canvas');
    _particleCanvas.style.cssText = 'position:absolute;inset:0;pointer-events:none;border-radius:inherit;overflow:hidden;z-index:5;';
    _particleCanvas.width  = card.offsetWidth  || 360;
    _particleCanvas.height = card.offsetHeight || 200;
    card.style.position = card.style.position || 'relative';
    card.appendChild(_particleCanvas);
    _particleCtx = _particleCanvas.getContext('2d');
}

function _lanzarParticulas(esSuma) {
    _setupParticleCanvas();
    if (!_particleCtx) return;
    cancelAnimationFrame(_particleFrame);

    const W  = _particleCanvas.width;
    const H  = _particleCanvas.height;
    const pts = [];
    const n   = esSuma ? 28 : 14;

    for (let i = 0; i < n; i++) {
        const angle = esSuma
            ? (-Math.PI / 2) + (Math.random() - 0.5) * Math.PI * 1.1
            : (Math.PI / 2)  + (Math.random() - 0.5) * Math.PI * 0.8;
        const speed = 1.8 + Math.random() * 3.2;
        const colors = esSuma
            ? ['#34d399','#60a5fa','#a78bfa','#6ee7b7']
            : ['#f87171','#fca5a5','#fb923c'];
        pts.push({
            x     : W * 0.18 + Math.random() * W * 0.35,
            y     : H * 0.55,
            vx    : Math.cos(angle) * speed,
            vy    : Math.sin(angle) * speed,
            r     : 1.5 + Math.random() * 2.2,
            alpha : 1,
            color : colors[Math.floor(Math.random() * colors.length)],
        });
    }

    function tick() {
        _particleCtx.clearRect(0, 0, W, H);
        let alive = false;
        for (const p of pts) {
            p.x     += p.vx;
            p.y     += p.vy;
            p.vy    += 0.07;
            p.alpha -= 0.024;
            if (p.alpha <= 0) continue;
            alive = true;
            _particleCtx.globalAlpha = p.alpha;
            _particleCtx.fillStyle   = p.color;
            _particleCtx.beginPath();
            _particleCtx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            _particleCtx.fill();
        }
        _particleCtx.globalAlpha = 1;
        if (alive) _particleFrame = requestAnimationFrame(tick);
        else _particleCtx.clearRect(0, 0, W, H);
    }
    tick();
}

function _mostrarBadge(diferencia) {
    let badge = document.getElementById('_ptsBadge');
    if (!badge) {
        badge = document.createElement('span');
        badge.id = '_ptsBadge';
        badge.style.cssText = [
            'position:absolute',
            'left:0', 'bottom:calc(100% + 6px)',
            'font-family:inherit',
            'font-size:13px',
            'font-weight:900',
            'letter-spacing:-0.01em',
            'padding:4px 10px',
            'border-radius:999px',
            'pointer-events:none',
            'z-index:10',
            'white-space:nowrap',
            'opacity:0',
        ].join(';');
        const el = document.getElementById('userPoints');
        if (el) { el.style.position = 'relative'; el.appendChild(badge); }
    }

    const esSuma = diferencia > 0;
    badge.textContent = (esSuma ? '▲ +' : '▼ ') + Math.abs(diferencia).toLocaleString('es-AR');
    if (esSuma) {
        badge.style.background = 'rgba(16,185,129,0.18)';
        badge.style.border     = '1px solid rgba(16,185,129,0.35)';
        badge.style.color      = '#34d399';
    } else {
        badge.style.background = 'rgba(239,68,68,0.14)';
        badge.style.border     = '1px solid rgba(239,68,68,0.3)';
        badge.style.color      = '#f87171';
    }

    badge.style.animation = 'none';
    void badge.offsetWidth;
    badge.style.animation = '_badgePop 2.4s cubic-bezier(.22,1,.36,1) forwards';
}

function _pulsarBordeCard(esSuma) {
    const card = document.getElementById('card');
    if (!card) return;
    let ring = document.getElementById('_glowRing');
    if (!ring) {
        ring = document.createElement('div');
        ring.id = '_glowRing';
        ring.style.cssText = 'position:absolute;inset:-2px;border-radius:inherit;pointer-events:none;z-index:4;opacity:0;';
        card.appendChild(ring);
    }
    ring.style.boxShadow = esSuma
        ? '0 0 0 2px rgba(16,185,129,0.5), 0 0 28px rgba(16,185,129,0.2)'
        : '0 0 0 2px rgba(239,68,68,0.45), 0 0 28px rgba(239,68,68,0.18)';
    ring.style.animation = 'none';
    void ring.offsetWidth;
    ring.style.animation = '_glowFade 2.2s ease forwards';
}

// Inyectar keyframes una sola vez al cargar
(function _inyectarKeyframes() {
    if (document.getElementById('_pts_kf')) return;
    const s = document.createElement('style');
    s.id = '_pts_kf';
    s.textContent = `
        @keyframes _badgePop {
            0%   { opacity:0; transform:translateY(10px) scale(0.75); }
            15%  { opacity:1; transform:translateY(-5px) scale(1.1);  }
            28%  { transform:translateY(0)  scale(1);    opacity:1;   }
            72%  { opacity:1; transform:translateY(0)  scale(1);      }
            100% { opacity:0; transform:translateY(-12px) scale(0.88);}
        }
        @keyframes _glowFade {
            0%   { opacity:1; }
            55%  { opacity:1; }
            100% { opacity:0; }
        }
        @keyframes _numBounceUp {
            0%  { transform:translateY(0)   scale(1);    color:#fff; }
            35% { transform:translateY(-7px) scale(1.05); color:#34d399; }
            65% { transform:translateY(0)   scale(1);    color:#34d399; }
            100%{ transform:translateY(0)   scale(1);    color:#fff; }
        }
        @keyframes _numBounceDown {
            0%  { transform:translateY(0)  scale(1);    color:#fff; }
            35% { transform:translateY(6px) scale(0.96); color:#f87171; }
            65% { transform:translateY(0)  scale(1);    color:#f87171; }
            100%{ transform:translateY(0)  scale(1);    color:#fff; }
        }
    `;
    document.head.appendChild(s);
})();

function animarPuntos(nuevoValor) {
    const el = document.getElementById('userPoints');
    if (!el) return;

    const anterior   = _puntosAnteriores ?? nuevoValor;
    const diferencia = nuevoValor - anterior;

    if (diferencia === 0) {
        el.innerText = nuevoValor.toLocaleString('es-AR');
        return;
    }

    const esSuma = diferencia > 0;

    // 1. Partículas
    _lanzarParticulas(esSuma);

    // 2. Badge con el delta
    _mostrarBadge(diferencia);

    // 3. Glow en el borde de la tarjeta
    _pulsarBordeCard(esSuma);

    // 4. Bounce + color del número
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = (esSuma ? '_numBounceUp' : '_numBounceDown') + ' 0.7s cubic-bezier(.22,1,.36,1) both';

    // 5. Contador animado con ease-out cúbico
    if (_contadorTimer) clearInterval(_contadorTimer);
    const duracion = 950;
    const pasos    = 48;
    let paso       = 0;

    _contadorTimer = setInterval(() => {
        paso++;
        const t = paso / pasos;
        const e = 1 - Math.pow(1 - t, 3);
        el.innerText = Math.round(anterior + diferencia * e).toLocaleString('es-AR');

        if (paso >= pasos) {
            clearInterval(_contadorTimer);
            _contadorTimer = null;
            el.innerText = nuevoValor.toLocaleString('es-AR');
        }
    }, duracion / pasos);
}

// ── Puntos grandes: achicar el número para que no empuje al PIN ──
function ajustarPuntos() {
    const el = document.getElementById('userPoints');
    const fila = el && el.closest('.wc-mid');
    const pin = fila && fila.querySelector('.wc-pin');
    if (!pin || !fila.clientWidth) return;              // tarjeta oculta
    el.style.fontSize = '';                             // tamaño normal
    const libre = fila.clientWidth - pin.offsetWidth - (parseFloat(getComputedStyle(fila).columnGap) || 0);
    const ancho = el.offsetWidth;
    if (ancho > libre) el.style.fontSize = Math.floor(parseFloat(getComputedStyle(el).fontSize) * libre / ancho) + 'px';
}

(function () {
    const el = document.getElementById('userPoints');
    const fila = el && el.closest('.wc-mid');
    if (!fila) return;
    new MutationObserver(ajustarPuntos).observe(el, { childList: true, characterData: true, subtree: true });
    if (window.ResizeObserver) new ResizeObserver(ajustarPuntos).observe(fila);
    document.fonts?.ready.then(ajustarPuntos);
})();

// ── Listener en tiempo real ────────────────────────────────
function iniciarListenerUsuario(tarjeta) {
    // Limpiamos cualquier listener anterior para no acumular suscripciones
    detenerListenerUsuario();

    _unsubscribeUsuario = db.collection('usuarios').doc(tarjeta)
        .onSnapshot(
            (docSnap) => {
                if (!docSnap.exists) return;
                const datosNuevos = docSnap.data();

                // Si no hay sesión activa todavía (p.ej. se llamó antes de mostrar la app) ignoramos
                if (!usuarioActual) return;

                const puntosNuevos    = datosNuevos.puntos ?? 0;
                const puntosAnteriores = usuarioActual.puntos ?? 0;

                // Actualizamos el objeto global
                usuarioActual = datosNuevos;

                // Solo animamos si hubo un cambio real en los puntos
                if (puntosNuevos !== puntosAnteriores) {
                    _puntosAnteriores = puntosAnteriores;
                    animarPuntos(puntosNuevos);
                    _puntosAnteriores = puntosNuevos;

                    // Actualizamos progreso, premios e historial silenciosamente
                    renderProgreso();
                    renderPremios();
                    renderHistorial();
                }
            },
            (error) => {
                // Error de permisos o de red: no explotamos, solo logueamos
                console.warn('[Listener] Error en onSnapshot:', error.code, error.message);
                // Si es un error de autenticación lo ignoramos; para otros, reintentamos en 10s
                if (error.code !== 'permission-denied') {
                    setTimeout(() => {
                        if (usuarioActual) iniciarListenerUsuario(usuarioActual.tarjeta);
                    }, 10_000);
                }
            }
        );
}

function detenerListenerUsuario() {
    if (_unsubscribeUsuario) {
        try { _unsubscribeUsuario(); } catch (_) { /* silencioso */ }
        _unsubscribeUsuario = null;
    }
}

// ── Helpers de UI ──────────────────────────────────────────
function showLoader()     { Splash.show(); }
function hideLoader(opts) { Splash.hide(opts); }

function setLoginLoading(loading) {
    const btn     = document.getElementById('loginBtn');
    const text    = document.getElementById('loginBtnText');
    const arrow   = document.getElementById('loginBtnArrow');
    const spinner = document.getElementById('loginBtnSpinner');
    if (!btn) return;
    btn.disabled = loading || !pinCompleto();
    btn.classList.toggle('opacity-60', loading);
    btn.classList.toggle('cursor-not-allowed', loading);
    text?.classList.toggle('hidden', loading);
    arrow?.classList.toggle('hidden', loading);
    spinner?.classList.toggle('hidden', !loading);
    if (loading) text.textContent = '';
    else text.textContent = 'Ingresar';
}

// ── El botón "Ingresar" se habilita recién con el PIN completo ──
function pinCompleto() {
    const input = document.getElementById('tarjetaInput');
    return !!input && input.value.trim().length === 4;
}
function actualizarBotonLogin() {
    const btn = document.getElementById('loginBtn');
    if (btn) btn.disabled = !pinCompleto();
}
document.getElementById('tarjetaInput')?.addEventListener('input', actualizarBotonLogin);
window.addEventListener('pageshow', actualizarBotonLogin);   // el navegador puede restaurar lo escrito
actualizarBotonLogin();

// Configuración de premios — se carga dinámicamente desde Firebase
// (colección "productos" con canjeable: true)
let premios = [];

// ── Callback global: cuando productos cambian en RT ────────
window._onProductosActualizados = function() {
    // Recalculamos los premios canjeables
    premios = productos
        .filter(p => p.aparece === 'canje' || p.aparece === 'ambos' || (p.aparece === undefined && p.canjeable !== false))
        .sort((a, b) => (a.puntosCanje ?? a.puntos ?? 0) - (b.puntosCanje ?? b.puntos ?? 0));

    // Solo re-renderizamos si hay sesión activa
    if (usuarioActual) {
        if (typeof renderProgreso    === 'function') renderProgreso();
        if (typeof renderPremios     === 'function') renderPremios();
        if (typeof renderGanaPuntos  === 'function') renderGanaPuntos();
    }
};

// ── Callback global: cuando publicidad cambia en RT ────────
// Secciones internas a las que puede apuntar un botón del anuncio
const AD_SECCIONES = ['inicio', 'canjes', 'sumar', 'mas', 'actividad'];

// Convierte un botón guardado en Firestore en una URL segura (o una sección interna)
function adResolverDestino(b) {
    if (!b || !b.texto || !b.destino) return null;
    const destino = String(b.destino).trim();
    if (b.tipo === 'seccion') {
        return AD_SECCIONES.includes(destino) ? { seccion: destino } : null;
    }
    if (b.tipo === 'whatsapp') {
        const num = destino.replace(/\D/g, '');
        return num.length >= 8 ? { url: 'https://wa.me/' + num } : null;
    }
    // tipo 'url': solo http(s), nunca javascript: ni data:
    try {
        const u = new URL(/^https?:\/\//i.test(destino) ? destino : 'https://' + destino);
        return (u.protocol === 'https:' || u.protocol === 'http:') ? { url: u.href } : null;
    } catch (_) { return null; }
}

// Devuelve la lista de anuncios activos y completos.
// Formato nuevo: { anuncios: [ ... ] }. Formato viejo (un solo anuncio en el documento): se trata como lista de 1.
function adNormalizarLista(data) {
    if (!data) return [];
    const lista = Array.isArray(data.anuncios) ? data.anuncios : (data.titulo ? [data] : []);
    // enNovedades === false: el anuncio es solo para el modal, no va al carrusel
    return lista.filter(a => a && a.activa && a.imagen && a.titulo && a.enNovedades !== false && !adVencido(a));
}

// Fecha de hoy (hora local) como AAAA-MM-DD
function adHoyLocal() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// El admin puede poner "Termina el": se muestra hasta el final de ese día
function adVencido(a) {
    return /^\d{4}-\d{2}-\d{2}$/.test(a.vence || '') && adHoyLocal() > a.vence;
}

// Texto negro o blanco según qué tan claro es el color (para que el botón se lea siempre)
function adTextoSobre(hex) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || '');
    if (!m) return '#111';
    const [r, g, b] = [m[1], m[2], m[3]].map(x => parseInt(x, 16));
    return (0.299 * r + 0.587 * g + 0.114 * b) > 150 ? '#111' : '#fff';
}

// Crea la tarjeta de UN anuncio (con sus botones)
function adCrearSlide(a, primero) {
    const slide = document.createElement('div');
    slide.className = 'ad-banner';
    if (/^#[0-9a-f]{6}$/i.test(a.color || '')) {
        slide.style.setProperty('--ad-accent', a.color);
        slide.style.setProperty('--ad-on', adTextoSobre(a.color));
    }

    const wrap = document.createElement('div');
    wrap.className = 'ad-banner-img-wrap';
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    if (!primero) img.loading = 'lazy';
    img.src = a.imagen;
    wrap.appendChild(img);

    const divi = document.createElement('div');
    divi.className = 'ad-banner-divider';

    const content = document.createElement('div');
    content.className = 'ad-banner-content';

    const tag = document.createElement('div');
    tag.className = 'ad-banner-tag';
    const dot = document.createElement('span');
    dot.className = 'ad-banner-tag-dot';
    const tagTxt = document.createElement('span');
    tagTxt.className = 'ad-banner-tag-text';
    tagTxt.textContent = a.tag || 'Promo activa';
    tag.append(dot, tagTxt);

    const title = document.createElement('p');
    title.className = 'ad-banner-title';
    title.textContent = a.titulo;
    const sub = document.createElement('p');
    sub.className = 'ad-banner-sub';
    sub.textContent = a.subtitulo || '';

    content.append(tag, title, sub);

    const botones = (Array.isArray(a.botones) ? a.botones : []).slice(0, 2);
    const cont = document.createElement('div');
    cont.className = 'ad-banner-btns';
    botones.forEach((b) => {
        const dest = adResolverDestino(b);
        if (!dest) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ad-btn ' + (b.estilo === 'secundario' ? 'ad-btn-sec' : 'ad-btn-pri');
        btn.textContent = b.texto;
        btn.addEventListener('click', () => {
            if (dest.seccion && typeof irA === 'function') irA(dest.seccion);
            else if (dest.url) window.open(dest.url, '_blank', 'noopener,noreferrer');
        });
        cont.appendChild(btn);
    });
    slide.append(wrap, divi, content);
    // Los botones van como fila propia de la tarjeta (a todo el ancho), no dentro de la columna de texto
    if (cont.children.length) slide.appendChild(cont);
    return slide;
}

// ── Carrusel de anuncios ──
let _adFirma = '';
let _adTimer = null;
let _adPausaHasta = 0;
let _adListeners = false;

function adIndiceActual() {
    const track = document.getElementById('adTrack');
    if (!track || !track.clientWidth) return 0;
    return Math.round(track.scrollLeft / track.clientWidth);
}

function adMarcarDot() {
    const i = adIndiceActual();
    document.querySelectorAll('#adDots .ad-dot').forEach((d, n) => d.classList.toggle('on', n === i));
}

function adIrA(i, suave = true) {
    const track = document.getElementById('adTrack');
    if (!track) return;
    track.scrollTo({ left: i * track.clientWidth, behavior: suave ? 'smooth' : 'auto' });
}

function adIniciarAutoplay(total) {
    clearInterval(_adTimer);
    _adTimer = null;
    if (total < 2) return;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    _adTimer = setInterval(() => {
        const track = document.getElementById('adTrack');
        if (!track || !track.clientWidth) return;          // sección oculta
        if (document.hidden || Date.now() < _adPausaHasta) return; // pestaña oculta o el usuario está tocando
        adIrA((adIndiceActual() + 1) % total);
    }, 6000);
}

// ══════════ PIE DEL INICIO ══════════
function pieAlternar() {
    const abierto = document.getElementById('pieInicio').classList.toggle('abierto');
    const b = document.getElementById('pieMas');
    b.setAttribute('aria-expanded', abierto ? 'true' : 'false');
    b.querySelector('span').textContent = abierto ? 'Mostrar menos' : 'Mostrar más';
}

// Fecha y hora del ingreso actual
function pieMarcarIngreso() {
    const el = document.getElementById('pieIngreso');
    if (!el) return;
    const d = new Date();
    const dos = n => String(n).padStart(2, '0');
    const mes = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][d.getMonth()];
    el.textContent = `Último ingreso: ${dos(d.getDate())}/${mes}/${d.getFullYear()} · ${dos(d.getHours())}:${dos(d.getMinutes())} hs`;
    el.hidden = false;
}

// ══════════ SUGERENCIAS (tarjetas grandes apiladas al final del Inicio) ══════════
let _feedFirma = '';
let _feedListeners = false;
let _feedRaf = null;

function adFeedCrear(a) {
    const card = document.createElement('article');
    card.className = 'feed-card';
    // Sin título = la imagen ya trae el texto
    const tono = (!a.titulo || a.feedTexto === 'ninguno') ? 'ninguno' : (a.feedTexto === 'oscuro' ? 'oscuro' : 'claro');
    const inner = document.createElement('div');
    inner.className = 'feed-in feed-' + tono;

    const img = document.createElement('img');
    img.alt = tono === 'ninguno' ? (a.titulo || 'Publicidad') : '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.src = a.imagen;
    inner.appendChild(img);

    // Toda la tarjeta es tocable y usa el destino del primer botón
    const boton = (Array.isArray(a.botones) ? a.botones : []).find(b => adResolverDestino(b));
    const dest = boton ? adResolverDestino(boton) : null;

    if (tono !== 'ninguno') {
        const txt = document.createElement('div');
        txt.className = 'feed-txt';
        const h = document.createElement('h4');
        h.textContent = a.titulo;
        txt.appendChild(h);
        if (a.subtitulo) {
            const p = document.createElement('p');
            p.textContent = a.subtitulo;
            txt.appendChild(p);
        }
        if (boton) {
            const s = document.createElement('span');
            s.textContent = boton.texto + ' →';
            txt.appendChild(s);
        }
        inner.appendChild(txt);
    }

    if (dest) {
        const link = document.createElement('button');
        link.type = 'button';
        link.className = 'feed-link';
        link.setAttribute('aria-label', (a.titulo || 'Publicidad') + ': ' + boton.texto);
        link.addEventListener('click', () => {
            if (dest.seccion && typeof irA === 'function') irA(dest.seccion);
            else if (dest.url) window.open(dest.url, '_blank', 'noopener,noreferrer');
        });
        inner.appendChild(link);
    }

    card.appendChild(inner);
    return card;
}

// Las tarjetas se frenan arriba y la siguiente les pasa por encima (cada una asoma 14 px)
function adFeedAcomodar() {
    const cont = document.getElementById('adFeedLista');
    const cards = [...document.querySelectorAll('#adFeedLista .feed-card')];
    if (!cont || !cards.length || !cards[0].offsetHeight) return;    // vista oculta
    // En PC van en grilla (ver CSS): se quita todo lo del apilado
    if (window.matchMedia('(min-width: 1024px)').matches) {
        cont.querySelector('.feed-cola')?.remove();
        cards.forEach(c => { c.style.top = ''; c.firstElementChild.style.transform = ''; });
        return;
    }
    const main = document.querySelector('.app-main');
    const abajo = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0;
    const arriba = 12;
    const paso = Math.min(14, 56 / Math.max(1, cards.length - 1));
    cards.forEach((c, i) => { c.style.top = (arriba + i * paso) + 'px'; });

    // Espacio al final para que la última tarjeta llegue a subir sobre las anteriores
    let cola = cont.querySelector('.feed-cola');
    if (!cola) { cola = document.createElement('div'); cola.className = 'feed-cola'; }
    if (cola !== cont.lastElementChild) cont.appendChild(cola);
    const ultima = cards[cards.length - 1];
    // El pie de abajo ya aporta recorrido: solo se agrega lo que falte
    const pie = document.getElementById('pieInicio');
    const altoPie = pie ? pie.offsetHeight + (parseFloat(getComputedStyle(pie).marginTop) || 0) : 0;
    const falta = window.innerHeight - abajo - parseFloat(ultima.style.top) - ultima.offsetHeight - 18 - altoPie;
    const alto = (cards.length > 1 ? Math.max(0, falta) : 0) + 'px';
    if (cola.style.height !== alto) cola.style.height = alto;
    adFeedEfecto();
}

// La tarjeta que queda tapada se achica un poco, para dar profundidad
function adFeedEfecto() {
    if (window.matchMedia('(min-width: 1024px)').matches) return;
    const cards = [...document.querySelectorAll('#adFeedLista .feed-card')];
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rects = cards.map(c => c.getBoundingClientRect());
    cards.forEach((c, i) => {
        let p = 0;
        if (rects[i + 1] && rects[i].height) p = Math.min(1, Math.max(0, (rects[i].bottom - rects[i + 1].top) / rects[i].height));
        c.firstElementChild.style.transform = p ? `scale(${(1 - 0.08 * p).toFixed(4)})` : '';
    });
}

function aplicarAdFeed(data) {
    const sec = document.getElementById('adFeed');
    const cont = document.getElementById('adFeedLista');
    if (!sec || !cont) return;
    const todos = data && Array.isArray(data.anuncios) ? data.anuncios : [];
    const lista = todos.filter(a => a && a.activa && a.enSugerencias && a.imagen && !adVencido(a));

    const firma = JSON.stringify(lista);
    if (firma !== _feedFirma) {
        _feedFirma = firma;
        cont.innerHTML = '';
        lista.forEach(a => cont.appendChild(adFeedCrear(a)));
    }
    sec.hidden = !lista.length;

    if (!_feedListeners) {
        _feedListeners = true;
        window.addEventListener('scroll', () => {
            if (_feedRaf) return;
            _feedRaf = requestAnimationFrame(() => { _feedRaf = null; adFeedEfecto(); });
        }, { passive: true });
        window.addEventListener('resize', adFeedAcomodar);
        // También recalcula cuando la sección pasa de oculta a visible
        if (window.ResizeObserver) {
            const ro = new ResizeObserver(adFeedAcomodar);
            ro.observe(cont);
            const pie = document.getElementById('pieInicio');
            if (pie) ro.observe(pie);
        }
    }
    adFeedAcomodar();
}

// Pinta los anuncios. Lo usan el listener en tiempo real y la carga inicial.
window.aplicarAdBanner = function(data) {
    aplicarAdFeed(data);
    const wrap  = document.getElementById('adBanner');
    const track = document.getElementById('adTrack');
    const dots  = document.getElementById('adDots');
    if (!wrap || !track) return;

    const lista = adNormalizarLista(data);
    if (!lista.length) {
        clearInterval(_adTimer);
        _adFirma = '';
        track.innerHTML = '';
        if (dots) dots.innerHTML = '';
        wrap.style.display = 'none';
        return;
    }

    // Solo reconstruimos si algo cambió (así no se pierde la posición del carrusel)
    const firma = JSON.stringify(lista);
    if (firma !== _adFirma) {
        _adFirma = firma;
        track.innerHTML = '';
        lista.forEach((a, i) => track.appendChild(adCrearSlide(a, i === 0)));
        track.scrollLeft = 0;

        dots.innerHTML = '';
        if (lista.length > 1) {
            lista.forEach((_, i) => {
                const d = document.createElement('button');
                d.type = 'button';
                d.className = 'ad-dot' + (i === 0 ? ' on' : '');
                d.setAttribute('aria-label', 'Anuncio ' + (i + 1));
                d.addEventListener('click', () => { _adPausaHasta = Date.now() + 10000; adIrA(i); });
                dots.appendChild(d);
            });
        }
        dots.style.display = lista.length > 1 ? 'flex' : 'none';
        adIniciarAutoplay(lista.length);
    }
    wrap.style.display = 'block';

    if (!_adListeners) {
        _adListeners = true;
        let raf = null;
        track.addEventListener('scroll', () => {
            if (raf) return;
            raf = requestAnimationFrame(() => { raf = null; adMarcarDot(); });
        }, { passive: true });
        ['pointerdown', 'touchstart', 'wheel'].forEach(ev =>
            track.addEventListener(ev, () => { _adPausaHasta = Date.now() + 10000; }, { passive: true }));
    }
};

// ── Callback global: cuando publicidad cambia en RT ────────
window._onPublicidadActualizada = function(data) {
    window.aplicarAdBanner(data);
};

// ══════════ ANUNCIOS EN MODAL (al ingresar) ══════════
// Se configuran en el admin (pestaña ADS): cada anuncio puede ir a Novedades, a modal, o a ambos.
const _adModalVistos = new Set();   // respaldo en memoria (también cuenta si el navegador bloquea el storage)
let _adModalCola = [];
let _adModalTotal = 0;
let _adModalPos = 0;
let _adModalCorriendo = false;

function adListaModales(data) {
    if (!data) return [];
    const lista = Array.isArray(data.anuncios) ? data.anuncios : (data.titulo ? [data] : []);
    return lista.filter(a => a && a.activa && a.modalActivo && a.imagen && a.titulo && !adVencido(a));
}

// Una marca por cliente + anuncio + "revisión" (el admin la cambia con "Volver a mostrar a todos")
function adModalClave(a) {
    const tarjeta = (typeof usuarioActual !== 'undefined' && usuarioActual && usuarioActual.tarjeta) || 'anon';
    return 'mqb_adm_' + tarjeta + '_' + (a.id || a.titulo) + '_' + (a.modalRev || 0);
}

function adModalYaVisto(a) {
    const k = adModalClave(a);
    if (_adModalVistos.has(k)) return true;
    const f = a.modalFrecuencia || 'una_vez';
    if (f === 'siempre') return false;
    try {
        const v = localStorage.getItem(k);
        if (f === 'diaria') return v === adHoyLocal();
        return v !== null;
    } catch (_) { return false; }
}

function adModalMarcarVisto(a) {
    const k = adModalClave(a);
    _adModalVistos.add(k);
    const f = a.modalFrecuencia || 'una_vez';
    if (f === 'siempre') return;
    try { localStorage.setItem(k, f === 'diaria' ? adHoyLocal() : '1'); } catch (_) {}
}

// Espera a que termine el splash y a que no haya otro modal importante (Términos) abierto
function adModalEsperarEscena() {
    return new Promise(resolve => {
        let intentos = 0;
        const tick = () => {
            const loader = document.getElementById('global-loader');
            const splashListo = !loader || loader.classList.contains('hidden-loader') || getComputedStyle(loader).display === 'none';
            const tyc = document.getElementById('tycOverlay');
            const tycAbierto = !!(tyc && tyc.classList.contains('open'));
            if (splashListo && !tycAbierto) return setTimeout(() => resolve(true), 350);
            if (++intentos > 40) return resolve(false);   // ~8 s: mejor no mostrarlo que taparlo
            setTimeout(tick, 200);
        };
        tick();
    });
}

function adModalPintar(a) {
    const card = document.getElementById('adModalCard');
    if (/^#[0-9a-f]{6}$/i.test(a.color || '')) {
        card.style.setProperty('--ad-accent', a.color);
        card.style.setProperty('--ad-on', adTextoSobre(a.color));
    } else {
        card.style.removeProperty('--ad-accent');
        card.style.removeProperty('--ad-on');
    }
    document.getElementById('adModalTag').textContent = a.tag || 'Novedad';
    document.getElementById('adModalTitulo').textContent = a.titulo;

    const txt = String(a.descripcion || a.subtitulo || '').trim();
    const t = document.getElementById('adModalTexto');
    t.textContent = txt;
    t.hidden = !txt;

    const img = document.getElementById('adModalImg');
    img.style.display = '';
    img.alt = a.titulo;
    img.src = a.imagen;
    // Fondo desenfocado detrás de la imagen
    img.parentElement.style.setProperty('--adm-img', 'url(' + JSON.stringify(String(a.imagen)) + ')');
    // Cada anuncio empieza desde arriba
    card.querySelector('.adm-scroll').scrollTop = 0;

    const stickerEl = document.getElementById('adModalSticker');
    if (stickerEl) {
        const stickerTxt = String(a.sticker || a.badge || '').trim();
        stickerEl.textContent = stickerTxt;
        stickerEl.hidden = !stickerTxt;
    }

    document.getElementById('adModalCount').textContent = _adModalTotal > 1 ? (_adModalPos + ' de ' + _adModalTotal) : '';

    const cont = document.getElementById('adModalBtns');
    cont.innerHTML = '';
    (Array.isArray(a.botones) ? a.botones : []).slice(0, 2).forEach(b => {
        const dest = adResolverDestino(b);
        if (!dest) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ad-btn ' + (b.estilo === 'secundario' ? 'ad-btn-sec' : 'ad-btn-pri');
        btn.textContent = b.texto;
        btn.addEventListener('click', () => {
            adModalCerrar(true);   // si el cliente toca un botón, no le mostramos más modales encima
            if (dest.seccion && typeof irA === 'function') irA(dest.seccion);
            else if (dest.url) window.open(dest.url, '_blank', 'noopener,noreferrer');
        });
        cont.appendChild(btn);
    });
}

async function adModalSiguiente() {
    const a = _adModalCola.shift();
    const ov = document.getElementById('adModalOverlay');
    if (!a || !ov || typeof usuarioActual === 'undefined' || !usuarioActual) { _adModalCorriendo = false; return; }
    _adModalPos++;
    adModalMarcarVisto(a);
    // Precargamos la imagen para que el modal no aparezca "vacío" (máx. 2,5 s)
    await new Promise(res => { const im = new Image(); im.onload = im.onerror = res; im.src = a.imagen; setTimeout(res, 2500); });
    adModalPintar(a);
    ov.classList.add('open');
    ov.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    const c = document.getElementById('adModalBtnCerrar');
    if (c) c.focus({ preventScroll: true });
}

window.adModalCerrar = function (sinSiguiente) {
    const ov = document.getElementById('adModalOverlay');
    if (!ov || !ov.classList.contains('open')) return;
    ov.classList.remove('open');
    ov.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (sinSiguiente) _adModalCola = [];
    setTimeout(() => {
        if (_adModalCola.length) adModalSiguiente();
        else _adModalCorriendo = false;
    }, 380);
};

document.addEventListener('keydown', e => { if (e.key === 'Escape') window.adModalCerrar(); });

// Se llama al ingresar (después de Términos y Condiciones). Muestra los modales pendientes uno tras otro.
window.mostrarAnunciosModalSiCorresponde = async function () {
    if (_adModalCorriendo || typeof usuarioActual === 'undefined' || !usuarioActual) return;
    _adModalCorriendo = true;
    try {
        const data = await getAdConfig();
        const pendientes = adListaModales(data).filter(a => !adModalYaVisto(a));
        if (!pendientes.length) { _adModalCorriendo = false; return; }
        const listo = await adModalEsperarEscena();
        if (!listo || !usuarioActual) { _adModalCorriendo = false; return; }
        _adModalCola = pendientes;
        _adModalTotal = pendientes.length;
        _adModalPos = 0;
        adModalSiguiente();
    } catch (e) {
        console.warn('[Anuncios modal]', e);
        _adModalCorriendo = false;
    }
};

// ══════════ INGRESO CON BIOMETRÍA ══════════
// Usa el desbloqueo que ya tenga el celular (huella, rostro, PIN o patrón) mediante WebAuthn.
// Es un bloqueo en ESTE dispositivo sobre el PIN guardado: no hay verificación en servidor.
const BIO_KEY = 'mqb_bio';   // { id: credencial en base64, tarjeta }

function bioLeer() {
    try {
        const d = JSON.parse(localStorage.getItem(BIO_KEY));
        return d && d.id && d.tarjeta ? d : null;
    } catch (_) { return null; }
}

async function bioDisponible() {
    try {
        return !!window.PublicKeyCredential &&
            await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch (_) { return false; }
}

const bioAzar = () => crypto.getRandomValues(new Uint8Array(32));

// Muestra u oculta el botón del login, la invitación y la fila de "Cuenta"
async function bioPintar() {
    const datos = bioLeer();
    const disponible = await bioDisponible();
    const tarjeta = usuarioActual && usuarioActual.tarjeta;
    const activa = !!(datos && datos.tarjeta === tarjeta);

    const btnLogin = document.getElementById('bioLoginBtn');
    if (btnLogin) btnLogin.hidden = !(datos && localStorage.getItem('puntos_user_pin'));

    const fila = document.getElementById('bioMenu');
    if (fila) {
        fila.hidden = !(tarjeta && (disponible || activa));
        fila.setAttribute('aria-checked', String(activa));   // mueve el interruptor
        document.getElementById('bioMenuSub').textContent = activa
            ? 'Activado en este celular'
            : 'Con huella, rostro o bloqueo del celular';
    }

    const invita = document.getElementById('bioInvita');
    if (invita) invita.hidden = !(tarjeta && disponible && !activa && !localStorage.getItem('mqb_bio_no_' + tarjeta));
}

// Confirmación visible al activar (tilde verde) o desactivar (cruz roja)
let _hudTimer = null;
function bioAviso(titulo, detalle, activa = true) {
    const hud = document.getElementById('mqbBioHud');
    if (!hud) return;
    clearTimeout(_hudTimer);
    hud.classList.remove('active');
    void hud.offsetWidth;          // reinicia las animaciones
    document.getElementById('hudSquircle').classList.toggle('is-off', !activa);
    document.getElementById('hudStrokePath').setAttribute('d',
        activa ? 'M6.5 14.8l5.2 5.2L21.5 9.2' : 'M8.5 8.5l11 11M19.5 8.5l-11 11');
    document.getElementById('hudTitle').textContent = titulo;
    document.getElementById('hudSub').textContent = detalle;
    hud.classList.add('active');
    _hudTimer = setTimeout(() => hud.classList.remove('active'), 2600);
}

async function bioActivar() {
    const tarjeta = usuarioActual.tarjeta;
    const msg = document.getElementById('bioInvitaMsg');
    try {
        const cred = await navigator.credentials.create({ publicKey: {
            challenge: bioAzar(),
            rp: { name: 'Más que Burgers' },
            user: {
                id: new TextEncoder().encode('mqb-' + tarjeta),
                name: usuarioActual.nombre || tarjeta,
                displayName: usuarioActual.nombre || tarjeta,
            },
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
            authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
            timeout: 60000,
        } });
        const id = btoa(String.fromCharCode(...new Uint8Array(cred.rawId)));
        localStorage.setItem(BIO_KEY, JSON.stringify({ id, tarjeta }));
        if (msg) msg.textContent = '';
        bioAviso('Biometría activada', 'Entrás sin escribir el PIN');
    } catch (e) {
        console.warn('[Biometría] No se activó:', e.name, e.message);
        const texto = 'No se pudo activar. Probá de nuevo.';
        if (msg) msg.textContent = texto;
        const sub = document.getElementById('bioMenuSub');
        if (sub) sub.textContent = texto;
        return;
    }
    bioPintar();
}

function bioAlternar() {
    const datos = bioLeer();
    if (datos && datos.tarjeta === usuarioActual.tarjeta) {
        localStorage.removeItem(BIO_KEY);
        bioPintar();
        bioAviso('Biometría desactivada', 'Vas a entrar con el PIN', false);
    } else {
        bioActivar();
    }
}

function bioDescartar() {
    localStorage.setItem('mqb_bio_no_' + usuarioActual.tarjeta, '1');
    bioPintar();
}

// automatico = se lanzó solo al abrir la app, sin que el cliente toque el botón
async function bioIngresar(automatico) {
    const datos = bioLeer();
    const pin = localStorage.getItem('puntos_user_pin');
    if (!datos || !pin) return;
    const btn = document.getElementById('bioLoginBtn');
    btn.disabled = true;
    try {
        // Primero la verificación: el navegador exige que salga directo del toque
        await navigator.credentials.get({ publicKey: {
            challenge: bioAzar(),
            allowCredentials: [{ type: 'public-key', transports: ['internal'], id: Uint8Array.from(atob(datos.id), c => c.charCodeAt(0)) }],
            userVerification: 'required',
            timeout: 60000,
        } });
    } catch (e) {
        console.warn('[Biometría]', e.name, e.message);
        // Si se lanzó solo y se canceló (o el navegador exige un toque), queda el botón sin avisos
        if (!automatico) showInlineMessage('No pudimos verificarte. Ingresá con tu PIN.', 'warn');
        btn.disabled = false;
        return;
    }
    const login = document.getElementById('loginSection');
    const app = document.getElementById('appSection');
    const volverAlLogin = () => {
        cancelarIngresoSuave();
        app.classList.add('hidden');
        login.classList.remove('hidden');
    };
    iniciarIngresoSuave(localStorage.getItem('mqb_ultimo_nombre') || '');
    login.classList.add('hidden');
    app.classList.remove('hidden');
    if (typeof irA === 'function') irA('inicio');
    try {
        await _dbListo;
        await iniciarConPin(pin);
        if (!usuarioActual) volverAlLogin();
    } catch (e) {
        if (!usuarioActual) volverAlLogin();
        console.error('[Biometría]', e);
        showInlineMessage('No pudimos conectar. Probá de nuevo.', 'error');
    }
    btn.disabled = false;
}

// Al actualizar, que el navegador no recupere la posición de scroll anterior
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

// Al cargar la página iniciamos base de datos y sesión
let _dbListo = Promise.resolve();

window.onload = async () => {
    const urlParams   = new URLSearchParams(window.location.search);
    const pinUrl      = urlParams.get('pin');
    const pinGuardado = localStorage.getItem('puntos_user_pin');

    // Sin sesión que verificar → login directo, sin esperar a la base
    // Con biometría activada se pide al ABRIR la app. Al actualizar la página la sesión sigue
    // (sessionStorage se mantiene al recargar y se borra al cerrar la pestaña o la app)
    const bloqueado = !pinUrl && !!pinGuardado && !!bioLeer() && !sessionStorage.getItem('mqb_sesion');
    if ((!pinUrl && !pinGuardado) || bloqueado) hideLoader({ instant: true });
    bioPintar();

    _dbListo = (async () => {
        await initProductos();

        // Iniciamos listeners en tiempo real de productos y publicidad
        iniciarListenerProductos();
        iniciarListenerPublicidad();

        // Premios = solo productos que se pueden canjear, ordenados por costo de canje asc
        premios = productos
            .filter(p => p.aparece === 'canje' || p.aparece === 'ambos' || (p.aparece === undefined && p.canjeable !== false))
            .sort((a, b) => (a.puntosCanje ?? a.puntos ?? 0) - (b.puntosCanje ?? b.puntos ?? 0));
    })();

    if (bloqueado) bioIngresar(true);   // pide la huella/rostro directamente

    try {
        await _dbListo;

        // ── Leer ?pin= de la URL (viene del QR del admin) ──────────
        if (pinUrl) {
            // Autocompletar el input para que el usuario lo vea si algo falla
            const inputTarjeta = document.getElementById('tarjetaInput');
            if (inputTarjeta) inputTarjeta.value = pinUrl;
            actualizarBotonLogin();
            // Limpiar la URL para que el PIN no quede visible en la barra ni en el historial
            window.history.replaceState({}, '', window.location.pathname);
            await iniciarConPin(pinUrl);
        } else if (pinGuardado && !bloqueado) {
            // Flujo normal: había un PIN guardado de una sesión anterior
            await iniciarConPin(pinGuardado);
        }
    } catch (e) {
        console.error("Error al conectar con Firebase.", e);
        if (!navigator.onLine) mostrarBannerOffline();
    }

    hideLoader();

    if (typeof iniciarEfecto3D === 'function') {
        iniciarEfecto3D();
    }
};

async function login() {
    // Tomamos el PIN del input
    const pin = document.getElementById("tarjetaInput").value.trim();
    if (!pinCompleto()) return;

    if (!navigator.onLine) {
        showInlineMessage("Sin conexión. Revisá tu WiFi o datos móviles.", "warn");
        mostrarBannerOffline();
        return;
    }

    setLoginLoading(true);
    try {
        // Si la base todavía está arrancando, esperamos
        await _dbListo;
    } catch (e) {
        setLoginLoading(false);
        showInlineMessage("No pudimos conectar. Probá de nuevo.", "error");
        return;
    }
    await iniciarConPin(pin, true);
    setLoginLoading(false);
    // Ingreso manual: siempre arrancamos en Inicio
    if (usuarioActual && typeof irA === 'function') irA('inicio');
}

async function iniciarConPin(pin, conOverlay) {
    // Usamos la nueva función para ir a buscar al usuario por su PIN
    const user = await getUsuarioByPin(pin);

    if (user) {
        // Verificamos que la tarjeta ya haya sido activada por el admin
        if (!user.asignada) {
            showInlineMessage("Esta cuenta no está activa.", "warn");
            return;
        }

        usuarioActual = user;
        pieMarcarIngreso();
        if (conOverlay) iniciarIngresoSuave(user.nombre);
        // Guardamos el PIN en la memoria del navegador para no pedirlo de nuevo
        localStorage.setItem('puntos_user_pin', pin);
        sessionStorage.setItem('mqb_sesion', '1');
        // La biometría es de una sola cuenta: si entra otra, se quita
        if (bioLeer() && bioLeer().tarjeta !== user.tarjeta) localStorage.removeItem(BIO_KEY);
        
        document.getElementById("loginSection").classList.add("hidden");
        document.getElementById("appSection").classList.remove("hidden");
        
        renderAll();
        localStorage.setItem('mqb_ultimo_nombre', user.nombre || '');
        completarDatosIngreso(user.nombre);
        // La app arranca arriba: cerramos el teclado y descartamos el scroll que traía el login
        document.activeElement?.blur();
        window.scrollTo(0, 0);
        requestAnimationFrame(() => window.scrollTo(0, 0));
        bioPintar();

        // Arrancamos el listener en tiempo real DESPUÉS de renderizar la UI
        _puntosAnteriores = user.puntos ?? 0;
        iniciarListenerUsuario(user.tarjeta);

        // ── Verificación de TyC con versión ───────────────────────
        // 1. Leer la versión activa desde Firebase (config/tyc.version)
        // 2. Compararla con lo que tiene guardado en localStorage este usuario
        // 3. Si coinciden → ya aceptó esta versión → entrar directo
        // 4. Si no coinciden → puede ser nuevo o puede que cambiaste los términos
        //    → verificar Firebase como respaldo → si aceptó ahí, guardar local y seguir
        //    → si no aceptó → mostrar modal TyC
        const tycLocalKey    = `tyc_v_${user.tarjeta}`;
        const versionActual  = await getConfigTycVersion();
        const versionLocal   = localStorage.getItem(tycLocalKey);

        if (versionLocal === versionActual) {
            // Ya aceptó esta versión → no molestar
            if (typeof mostrarPromoMundialSiCorresponde === 'function') {
                setTimeout(() => mostrarPromoMundialSiCorresponde(), 600);
            }
        } else {
            // No tiene local o es versión vieja → consultar Firebase
            const tyc = await getTycStatus(user.tarjeta);
            if (tyc && tyc.aceptado) {
                // Firebase dice que aceptó → sincronizamos localStorage y seguimos
                localStorage.setItem(tycLocalKey, versionActual);
                if (typeof mostrarPromoMundialSiCorresponde === 'function') {
                    setTimeout(() => mostrarPromoMundialSiCorresponde(), 600);
                }
            } else {
                // Nunca aceptó o rechazó → mostrar modal TyC
                // Guardamos la versión actual en window para que aceptarTyc() la use
                window._tycVersionActual = versionActual;
                if (typeof abrirTyc === 'function') abrirTyc();
            }
        }
    } else {
        showInlineMessage("El PIN ingresado es incorrecto o no existe.", "error");
    }
}

function logout() {
    // Detenemos todos los listeners antes de limpiar
    detenerListenerUsuario();
    detenerListenersGlobales();
    usuarioActual       = null;
    _puntosAnteriores   = null;

    // Borramos el PIN de la memoria al salir
    localStorage.removeItem('puntos_user_pin');
    localStorage.removeItem('mqb_ultimo_nombre');
    sessionStorage.removeItem('mqb_sesion');
    // Limpiamos el #hash para que la próxima cuenta arranque siempre en Inicio
    history.replaceState(null, '', location.pathname + location.search);
    // El iris del splash se abre sobre la pantalla y recién ahí recargamos
    showLoader();
    setTimeout(() => location.reload(), 750);
}

function renderAll() {
    document.getElementById("userName").innerText = usuarioActual.nombre;

    // Primera carga: mostramos sin animación
    const el = document.getElementById('userPoints');
    if (el) el.innerText = (usuarioActual.puntos ?? 0).toLocaleString();
    
    // Seguimos mostrando el número de tarjeta virtual como parte de la estética de la credencial
    document.getElementById("cardNumberDisplay").innerText = usuarioActual.tarjeta.replace(/(\d{4})(\d{4})/, '$1 $2');

    renderProgreso();
    renderPremios();
    renderHistorial();
}

function renderProgreso() {
    const costoProximo = p => p.puntosCanje ?? p.puntos ?? 0;
    const proximo = premios.find(p => costoProximo(p) > usuarioActual.puntos) || premios[premios.length - 1];
    const objetivo = costoProximo(proximo);
    const faltan = Math.max(objetivo - usuarioActual.puntos, 0);
    const porcentaje = Math.min((usuarioActual.puntos / objetivo) * 100, 100);

    document.getElementById("barraProgreso").style.width = `${porcentaje}%`;
    document.getElementById("porcentajeTexto").innerText = `${Math.round(porcentaje)}%`;
    
    document.getElementById("progresoTexto").innerHTML = faltan > 0 
        ? `Te faltan <b class="text-white">${faltan} pts</b> para tu <b>${proximo.nombre}</b>`
        : `<span class="text-blue-400 font-bold">¡Ya podés canjear todos los premios!</span>`;
}

function renderPremios() {
    const container = document.getElementById("premiosContainer");
    container.innerHTML = "";

    if (premios.length === 0) {
        container.innerHTML = `
            <div class="col-span-full glass p-10 rounded-3xl text-center text-slate-500 italic text-sm">
                Próximamente habrá premios disponibles para canjear 🍔
            </div>`;
        return;
    }

    const LIMITE = 5;
    const hayMas = premios.length > LIMITE;

    premios.forEach((p, i) => {
        const costoCanje = p.puntosCanje ?? p.puntos ?? 0;
        const puede = usuarioActual.puntos >= costoCanje;
        const tieneImagen = p.imagen && p.imagen.trim() !== '';
        const oculto = i >= LIMITE;
        const div = document.createElement('div');
        div.className = `premio-item glass p-6 rounded-3xl flex flex-col justify-between gap-6 transition-all hover:bg-white/[0.05]`;
        if (oculto) div.style.display = 'none';
        div.innerHTML = `
            <div class="flex gap-4">
                <div class="w-20 h-20 flex-shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-slate-800 flex items-center justify-center">
                    ${tieneImagen
                        ? `<img src="${p.imagen}" alt="${p.nombre}" loading="lazy" decoding="async" class="w-full h-full object-cover" onerror="this.parentElement.innerHTML='<span class=\'text-3xl\'>\u{1F354}</span>'">`
                        : `<span class="text-3xl">\u{1F354}</span>`
                    }
                </div>
                <div>
                    <h4 class="font-bold text-lg text-white leading-tight">${p.nombre}</h4>
                    <p class="text-[11px] text-slate-500 mt-1 uppercase font-semibold">${p.categoria || ''}</p>
                </div>
            </div>
            <div class="flex items-center justify-between border-t border-white/5 pt-4">
                <span class="text-blue-400 font-black tracking-tighter text-lg">${costoCanje} PTS</span>
                <button data-idx="${i}" ${puede ? '' : 'disabled'}
                    class="btn-canjear px-6 py-2 rounded-xl font-bold text-xs uppercase transition-all active:scale-95 ${
                    puede
                    ? 'bg-blue-600 shadow-lg shadow-blue-600/20 text-white cursor-pointer'
                    : 'bg-slate-800 text-slate-500 opacity-40 cursor-not-allowed'
                }">
                    ${puede ? '\u{00A1}Pod\u{00E9}s canjear!' : 'Te faltan pts'}
                </button>
            </div>
        `;
        container.appendChild(div);
        if (puede) {
            div.querySelector('.btn-canjear').addEventListener('click', () => abrirCanje(p));
        }
    });

    if (hayMas) {
        const extras = premios.length - LIMITE;
        const wrapper = document.getElementById('premiosVerMasWrapper');
        wrapper.innerHTML = `
            <div class="glass rounded-2xl overflow-hidden mt-2">
                <button id="btnVerMasPremios" class="ver-mas-btn" style="border-top:none" onclick="toggleVerMasPremios(this)">
                    <span id="btnVerMasPremiosText">Ver ${extras} canje${extras > 1 ? 's' : ''} más</span>
                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                        <polyline points="6 9 12 15 18 9"/>
                    </svg>
                </button>
            </div>`;
    } else {
        const wrapper = document.getElementById('premiosVerMasWrapper');
        if (wrapper) wrapper.innerHTML = '';
    }
}

function toggleVerMasPremios(btn) {
    const container = document.getElementById('premiosContainer');
    const items = container.querySelectorAll('.premio-item');
    const textSpan = document.getElementById('btnVerMasPremiosText');
    const LIMITE = 5;
    const expandido = btn.classList.contains('expanded');
    const extras = items.length - LIMITE;

    if (expandido) {
        items.forEach((el, i) => { if (i >= LIMITE) el.style.display = 'none'; });
        textSpan.textContent = `Ver ${extras} canje${extras > 1 ? 's' : ''} más`;
        btn.classList.remove('expanded');
    } else {
        items.forEach(el => el.style.display = '');
        textSpan.textContent = 'Ver menos';
        btn.classList.add('expanded');
    }
}

// ── MODAL DE CANJE ─────────────────────────────────────────
function abrirCanje(p) {
    const costoCanje = p.puntosCanje ?? p.puntos ?? 0;
    const tieneImagen = p.imagen && p.imagen.trim() !== '';

    // Imagen / emoji en el header
    const thumbEl = document.getElementById('canjeThumb');
    if (tieneImagen) {
        thumbEl.innerHTML = `<img src="${p.imagen}" alt="${p.nombre}" class="w-full h-full object-cover rounded-2xl" onerror="this.parentElement.innerHTML='<span class=\'text-3xl\'>🍔</span>'">`;
    } else {
        thumbEl.innerHTML = `<span class="text-3xl">🍔</span>`;
    }

    document.getElementById('canjeNombre').textContent   = p.nombre;
    document.getElementById('canjeCategoria').textContent = p.categoria || '';
    const saldo = usuarioActual.puntos ?? 0;
    const enPuntos = n => n.toLocaleString('es-AR') + ' pts';
    document.getElementById('canjeSaldo').textContent    = enPuntos(saldo);
    document.getElementById('canjePts').textContent      = '- ' + enPuntos(costoCanje);
    document.getElementById('canjeResto').textContent    = enPuntos(saldo - costoCanje);

    // Mensaje WhatsApp pre-cargado
    const tarjeta = usuarioActual.tarjeta || '';
    const nombre  = usuarioActual.nombre  || '';
    const msg = encodeURIComponent(
        `Hola! Quiero canjear mi premio: *${p.nombre}* (${costoCanje} pts)
` +
        `Nombre: ${nombre}
` +
        `Tarjeta: ${tarjeta}`
    );
    document.getElementById('canjeBtnWa').onclick = () => {
        window.open(`https://wa.me/5493735468085?text=${msg}`, '_blank');
    };

    document.getElementById('canjeOverlay').classList.add('open');
    document.body.style.overflow = 'hidden';
}

function cerrarCanje() {
    document.getElementById('canjeOverlay').classList.remove('open');
    document.body.style.overflow = '';
}

// html2canvas pesa ~200 KB: solo se descarga cuando alguien comparte/descarga un comprobante
let _h2cPromise = null;
function cargarHtml2Canvas() {
    if (window.html2canvas) return Promise.resolve();
    if (_h2cPromise) return _h2cPromise;
    _h2cPromise = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
        s.onload = () => resolve();
        s.onerror = () => { _h2cPromise = null; reject(new Error('No se pudo cargar html2canvas')); };
        document.head.appendChild(s);
    });
    return _h2cPromise;
}

function renderHistorial() {
    const container = document.getElementById("historialContainer");
    container.innerHTML = "";
    const filasHist = [];

    const logs = [...usuarioActual.historial].reverse().slice(0, 5);
    window.historialActual = logs; // Guardamos la referencia para el comprobante

    logs.forEach((h, index) => {
        const esSuma = h.puntos > 0;
        filasHist.push(`
            <div onclick="abrirComprobante(${index})" class="flex justify-between items-center p-5 ${index !== logs.length - 1 ? 'border-b border-white/5' : ''} cursor-pointer hover:bg-white/[0.04] transition-colors active:scale-[0.98]">
                <div class="flex items-center gap-4">
                    <div class="w-10 h-10 rounded-full flex items-center justify-center ${esSuma ? 'bg-emerald-500/10 text-emerald-500' : 'bg-rose-500/10 text-rose-500'}">
                        ${esSuma ? '↑' : '↓'}
                    </div>
                    <div>
                        <p class="text-sm font-bold text-slate-200">${h.descripcion}</p>
                        <p class="text-[10px] text-slate-500 uppercase font-black">${h.fecha}</p>
                    </div>
                </div>
                <span class="font-black ${esSuma ? 'text-emerald-400' : 'text-rose-400'}">
                    ${esSuma ? '+' : ''}${h.puntos}
                </span>
            </div>
        `);
    });
    container.innerHTML = filasHist.join('');
}

// ── SISTEMA DE COMPROBANTES ─────────────────────────────────

function abrirComprobante(index) {
    if (!window.historialActual || !window.historialActual[index]) return;
    const h = window.historialActual[index];
    const esSuma = h.puntos > 0;
    const anulado = /\banul/i.test(String(h.descripcion || ''));
    const fecha = window.mqbFecha ? window.mqbFecha(h.fecha) : h.fecha;
    const puntos = Math.abs(h.puntos).toLocaleString('es-AR');
    // Si el historial viejo no tiene idTx, se genera uno temporal (se mantiene mientras no se recargue)
    const idTx = h.idTx || (h._idTemp = h._idTemp || 'MQB-' + Math.random().toString(36).substr(2, 6).toUpperCase());

    // Pantalla de detalle
    const poner = (id, texto) => { document.getElementById(id).textContent = texto; };
    poner('detPuntos', (esSuma ? '+' : '- ') + puntos + ' pts');
    poner('detDesc', h.descripcion);
    poner('detTipo', anulado ? 'Operación anulada' : (esSuma ? 'Puntos acreditados' : 'Canje de premio'));
    poner('detFecha', fecha);
    poner('detNombre', usuarioActual.nombre);
    poner('detTx', idTx);

    const ico = document.getElementById('detIco');
    ico.classList.toggle('anulado', anulado);
    ico.innerHTML = anulado ? ICONOS_COMP.anulado : (esSuma ? ICONOS_COMP.suma : ICONOS_COMP.canje);
    const estado = document.getElementById('detEstado');
    estado.classList.toggle('anulado', anulado);
    estado.innerHTML = anulado ? ICONOS_COMP.anulado + 'Anulado' : ICONOS_COMP.ok + 'Aprobado';

    // Plantilla de la imagen que se comparte
    poner('compNombre', usuarioActual.nombre);
    poner('compOperacion', h.descripcion);
    poner('compFecha', fecha);
    poner('compPuntos', (esSuma ? '+' : '−') + puntos);
    poner('compTx', idTx);

    // De dónde venimos, para volver al mismo lugar
    const activa = document.querySelector('.vista.activa');
    const vista = activa ? activa.id.replace('vista-', '') : 'actividad';
    if (vista !== 'comprobante') window.compOrigen = { vista, scroll: window.scrollY };

    irA('comprobante');
    prepararComprobante();
}

const _svgComp = (d, ancho = 2) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${ancho}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONOS_COMP = {
    suma:    _svgComp('<line x1="17" y1="7" x2="7" y2="17"/><polyline points="17 17 7 17 7 7"/>'),
    canje:   _svgComp('<path d="M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>'),
    anulado: _svgComp('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>', 2.4),
    ok:      _svgComp('<circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-6"/>', 2.4),
};

// La flecha hace lo mismo que el botón "atrás" del celular
function cerrarComprobante() {
    history.back();
}

// ── Ingreso suave: overlay de verificación ──
// Cuánto dura cada momento (milisegundos)
const AUTH_VERIFICANDO_MS = 1400;
const AUTH_SALUDO_MS = 1300;
let authOverlayTimer = null;

function iniciarIngresoSuave(nombreCacheado = '', titulo = 'Verificando identidad...') {
    const el = document.getElementById('mqbAuthLoader');
    if (!el) return;

    clearTimeout(authOverlayTimer);
    el.classList.remove('ok');
    document.getElementById('mqbAuthTitle').textContent = titulo;
    document.getElementById('mqbAuthSub').textContent = 'Preparando tu tarjeta de puntos';
    el.classList.add('open');

    // Confirma identidad y disuelve hacia Inicio
    authOverlayTimer = setTimeout(() => {
        el.classList.add('ok');
        const primerNombre = (nombreCacheado || '').trim().split(' ')[0];
        document.getElementById('mqbAuthTitle').textContent = primerNombre
            ? `¡Hola, ${primerNombre}!`
            : '¡Identidad verificada!';
        document.getElementById('mqbAuthSub').textContent = 'Sesión iniciada';
        setTimeout(() => el.classList.remove('open'), AUTH_SALUDO_MS);
    }, AUTH_VERIFICANDO_MS);
}

function completarDatosIngreso(nombreReal = '') {
    const el = document.getElementById('mqbAuthLoader');
    const primerNombre = (nombreReal || '').trim().split(' ')[0];
    if (el && el.classList.contains('open') && primerNombre) {
        document.getElementById('mqbAuthTitle').textContent = `¡Hola, ${primerNombre}!`;
    }
}

function cancelarIngresoSuave() {
    clearTimeout(authOverlayTimer);
    document.getElementById('mqbAuthLoader')?.classList.remove('open', 'ok');
}

// ══════════ DESLIZAR PARA ACTUALIZAR (sin recargar la página) ══════════
(function () {
    const main = document.querySelector('#appSection .app-main');
    if (!main) return;

    const css = document.createElement('style');
    css.textContent = `
        /* Apaga el "recargar" nativo del navegador */
        html, body { overscroll-behavior-y: none; }
        #ptr { height:0; overflow:hidden; display:flex; flex-direction:column; align-items:center;
               justify-content:center; gap:8px; color:#94a3b8; font-size:12px; font-weight:600; }
        #ptr.suelto { transition:height .25s ease; }
        .opt2-pill { display:flex; align-items:center; gap:10px; flex-shrink:0; padding:7px 16px 7px 9px;
                     border-radius:999px; background:rgba(37,99,235,.12); border:1px solid rgba(37,99,235,.35);
                     transition:background .2s, border-color .2s; }
        .opt2-ring { position:relative; width:32px; height:32px; }
        .opt2-ring em { position:absolute; inset:0; display:grid; place-items:center; font-size:15px; font-style:normal; }
        .opt2-ring-svg { display:block; width:32px; height:32px; }
        .opt2-ring-svg circle { fill:none; stroke-width:3; stroke:rgba(148,163,184,.25); }
        .opt2-ring-svg .opt2-ring-progress { stroke:#2563eb; stroke-linecap:round; }
        .opt2-ring-progress {
            stroke-dasharray: 88;
            stroke-dashoffset: calc(88 - (var(--p, 0) * 88));
        }
        [data-state="loading"] .opt2-ring-progress { stroke-dashoffset:60; }
        [data-state="loading"] .opt2-ring-svg {
            animation: opt2Spin 0.9s linear infinite;
        }
        [data-state="ready"] .opt2-pill {
            background: rgba(16, 185, 129, 0.16);
            border-color: rgba(16, 185, 129, 0.45);
        }
        [data-state="ready"] .opt2-ring-svg .opt2-ring-progress { stroke:#10b981; }
        .opt2-ring strong { position:absolute; inset:3px; border-radius:50%; display:grid; place-items:center;
                            background:#10b981; color:#fff; font-size:15px; opacity:0; transform:scale(0); }
        [data-state="done"] .opt2-pill { background:rgba(16,185,129,.16); border-color:rgba(16,185,129,.45); }
        [data-state="done"] .opt2-ring-svg .opt2-ring-progress { stroke:#10b981; stroke-dashoffset:0; }
        /* La hamburguesa salta, se va y deja el check */
        [data-state="done"] .opt2-ring em { animation:mqbChau .45s ease forwards; }
        [data-state="done"] .opt2-ring strong { animation:mqbCheck .35s .35s cubic-bezier(.34,1.56,.64,1) forwards; }
        @keyframes mqbChau  { 50% { transform:translateY(-5px) scale(1.3); } 100% { transform:scale(0); opacity:0; } }
        @keyframes mqbCheck { to { transform:scale(1); opacity:1; } }
        @keyframes opt2Spin { to { transform: rotate(360deg); } }
    `;
    document.head.appendChild(css);

    const ptr = document.createElement('div');
    ptr.id = 'ptr';
    ptr.setAttribute('role', 'status');
    ptr.innerHTML = '<div class="opt2-pill">' +
        '<div class="opt2-ring"><svg class="opt2-ring-svg" viewBox="0 0 32 32" aria-hidden="true" style="transform:rotate(-90deg)">' +
        '<circle cx="16" cy="16" r="14"/><circle class="opt2-ring-progress" cx="16" cy="16" r="14"/></svg><em aria-hidden="true">🍔</em><strong aria-hidden="true">✓</strong></div>' +
        '<span></span></div>';
    main.prepend(ptr);
    const texto = ptr.querySelector('span');

    const UMBRAL = 70;      // cuánto hay que bajar para que actualice
    let x0 = 0, y0 = 0, dist = 0, activo = false, cargando = false;

    const alto = (h, suave) => {
        ptr.classList.toggle('suelto', suave);
        ptr.style.height = h + 'px';
    };

    main.addEventListener('touchstart', e => {
        const enComprobante = document.querySelector('.vista.activa')?.id === 'vista-comprobante';
        activo = !cargando && !!usuarioActual && !enComprobante && e.touches.length === 1 && window.scrollY <= 0;
        dist = 0;
        x0 = e.touches[0].clientX;
        y0 = e.touches[0].clientY;
    }, { passive: true });

    main.addEventListener('touchmove', e => {
        if (!activo) return;
        const dx = e.touches[0].clientX - x0;
        const dy = e.touches[0].clientY - y0;
        // Si es un gesto horizontal (carrusel) o hacia arriba, no hacemos nada
        if (!dist && (dy <= 0 || Math.abs(dx) > dy)) { activo = false; return; }
        if (e.cancelable) e.preventDefault();
        dist = Math.max(0, Math.min(110, dy * 0.5));   // resistencia
        alto(dist, false);
        ptr.style.setProperty('--p', Math.min(1, dist / UMBRAL));
        ptr.dataset.state = dist >= UMBRAL ? 'ready' : 'pulling';
        texto.textContent = dist >= UMBRAL ? 'Soltá para actualizar' : 'Deslizá para actualizar';
    }, { passive: false });

    async function actualizar() {
        const pin = localStorage.getItem('puntos_user_pin');
        if (!navigator.onLine || !pin) throw new Error('sin conexión');

        const user = await getUsuarioByPin(pin);
        if (!user) throw new Error('sin datos');
        if (!usuarioActual) return;          // cerró sesión mientras cargaba

        const antes = usuarioActual;
        usuarioActual = user;
        if (JSON.stringify(antes) !== JSON.stringify(user)) {
            document.getElementById('userName').innerText = user.nombre;
            _puntosAnteriores = antes.puntos ?? 0;
            animarPuntos(user.puntos ?? 0);
            _puntosAnteriores = user.puntos ?? 0;
            renderProgreso();
            renderPremios();
            renderHistorial();
        }
        window.aplicarAdBanner(await getAdConfig());
        iniciarListenerUsuario(user.tarjeta);
    }

    async function soltar() {
        if (!activo) return;
        activo = false;
        if (dist < UMBRAL) return alto(0, true);

        cargando = true;
        ptr.style.setProperty('--p', 1);
        ptr.dataset.state = 'loading';
        texto.textContent = 'Actualizando…';
        alto(72, true);

        try {
            await Promise.race([
                // mínimo 700 ms para que el giro no sea un parpadeo
                Promise.all([actualizar(), new Promise(r => setTimeout(r, 700))]),
                new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 8000)),
            ]);
            ptr.dataset.state = 'done';
            texto.textContent = 'Puntos al día';
            await new Promise(r => setTimeout(r, 1100));
        } catch (e) {
            console.warn('[Actualizar]', e.message);
            ptr.dataset.state = 'pulling';
            texto.textContent = 'No se pudo actualizar';
            await new Promise(r => setTimeout(r, 1200));
        }

        alto(0, true);
        cargando = false;
    }

    main.addEventListener('touchend', soltar);
    main.addEventListener('touchcancel', () => { activo = false; if (!cargando) alto(0, true); });
})();
