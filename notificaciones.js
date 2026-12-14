// Notificaciones push — lado cliente (app de puntos)
const VAPID_KEY = 'BKstzQUiL8D_DMDEwu5pQL19Wp4NKOLWWI0fDczcQNT4OtDo-dBoV_saO63Oe19mvmwCLiH2h-BqZlwa_TIRWho'; // Firebase > Configuración > Cloud Messaging > Certificados push web

(function () {
  const soportado = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
    && firebase.messaging && firebase.messaging.isSupported();
  if (!soportado) return; // En iPhone solo existe con la app agregada a la pantalla de inicio

  let registradoPara = null;
  let pidiendo = false;
  const tarjetaActual = () => (typeof usuarioActual !== 'undefined' && usuarioActual) ? usuarioActual.tarjeta : null;

  async function registrar(tarjeta) {
    const reg = await navigator.serviceWorker.ready;
    const token = await firebase.messaging().getToken({ vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
    await db.collection('push_tokens').doc(token).set({ tarjeta, actualizado: new Date().toISOString() });
  }

  // ── Interruptor "Notificaciones" en Cuenta ──
  // El navegador no deja revocar el permiso por código: "apagar" = borrar el token y
  // guardar una marca por tarjeta para que no se vuelva a registrar solo.
  const offKey = t => 'mqb_notif_off_' + t;
  const apagadoPara = t => !!t && localStorage.getItem(offKey(t)) === '1';
  const filaNotif = document.getElementById('notifMenu');
  const subNotif = document.getElementById('notifMenuSub');
  let cambiandoNotif = false;

  async function desregistrar() {
    try {
      const reg = await navigator.serviceWorker.ready;
      const token = await firebase.messaging().getToken({ vapidKey: VAPID_KEY, serviceWorkerRegistration: reg });
      await db.collection('push_tokens').doc(token).delete();
    } catch (e) {
      console.warn('No se pudo borrar el token de Firestore:', e);
    }
    // Invalida el token en FCM: aunque quedara el documento, ya no llegan avisos
    try { await firebase.messaging().deleteToken(); } catch (e) { console.warn('deleteToken:', e); }
  }

  const AYUDA_PC = 'Bloqueadas en el navegador: tocá el candado junto a la dirección → Notificaciones → Permitir, y recargá';
  let avisoHasta = 0;
  function avisoNotif(texto, ms = 8000) {
    avisoHasta = Date.now() + ms;
    subNotif.textContent = texto;
  }

  function pintarNotif() {
    if (!filaNotif) return;
    const t = tarjetaActual();
    const permiso = Notification.permission;
    const activas = permiso === 'granted' && !apagadoPara(t);
    filaNotif.setAttribute('aria-checked', String(activas));
    if (Date.now() < avisoHasta) return; // deja leer el mensaje
    subNotif.textContent = permiso === 'denied'
      ? AYUDA_PC
      : activas ? 'Activadas en este celular'
      : permiso === 'granted' ? 'Desactivadas'
      : 'Promos y novedades del local';
  }

  // Loader: reemplaza el interruptor por un spinner mientras Firebase responde
  const spinNotif = document.createElement('span');
  spinNotif.className = 'mqb-notif-spin';
  spinNotif.setAttribute('aria-hidden', 'true');
  if (filaNotif) filaNotif.appendChild(spinNotif);

  let textoCargando = false;
  function cargandoNotif(on, texto) {
    filaNotif.classList.toggle('cargando', on);
    filaNotif.setAttribute('aria-busy', String(on));
    if (on) { textoCargando = true; avisoNotif(texto, 60000); }
    else if (textoCargando) { textoCargando = false; avisoHasta = 0; } // no pisa mensajes de error
  }

  async function alternarNotif() {
    const t = tarjetaActual();
    if (!t || cambiandoNotif) return;
    if (Notification.permission === 'denied') { avisoNotif(AYUDA_PC, 12000); return; }
    cambiandoNotif = true;
    pidiendo = true; // frena el registro automático mientras se cambia
    const estabaActiva = filaNotif.getAttribute('aria-checked') === 'true';
    try {
      if (estabaActiva) {
        localStorage.setItem(offKey(t), '1');
        registradoPara = null;
        cargandoNotif(true, 'Desactivando…');
        await desregistrar();
        cargandoNotif(false);
        filaNotif.setAttribute('aria-checked', 'false');
        mostrarGraciasHud(4000, TXT_DESACTIVADO);
      } else {
        localStorage.removeItem(offKey(t));
        const permiso = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
        if (permiso === 'granted') {
          registradoPara = t;
          cargandoNotif(true, 'Activando…');
          await registrar(t);
          cargandoNotif(false);
          filaNotif.setAttribute('aria-checked', 'true');
          mostrarGraciasHud(4000);
        } else if (permiso === 'denied') {
          avisoNotif(AYUDA_PC, 12000);
        } else {
          // Chrome en PC bloquea el cartel tras cerrarlo varias veces y lo reemplaza por una campanita en la barra
          avisoNotif('No apareció el permiso: mirá la campanita o el candado junto a la dirección y elegí Permitir', 12000);
        }
      }
    } catch (e) {
      registradoPara = null;
      cargandoNotif(false);
      console.error('No se pudo cambiar el estado de los avisos:', e);
      avisoNotif('No se pudo activar (' + (e && (e.code || e.name) || 'error') + '). Probá de nuevo', 10000);
    }
    cargandoNotif(false);
    pidiendo = false;
    cambiandoNotif = false;
    pintarNotif();
  }

  if (filaNotif) {
    filaNotif.hidden = false; // solo se muestra si el navegador soporta push
    filaNotif.addEventListener('click', alternarNotif);
    pintarNotif();
  }

  // ── Banner para activar las notificaciones ──
  const NOTIF_DISMISS_KEY = 'mqb_notif_banner_dismissed_at';
  const NOTIF_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

  document.head.insertAdjacentHTML('beforeend', `<style>#mqbNotifBanner {
    position: fixed;
    left: 14px;
    right: 14px;
    bottom: calc(88px + env(safe-area-inset-bottom, 0px));
    z-index: 99981;
    margin: 0 auto;
    max-width: 390px;
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: 24px;
    padding: 16px;
    box-shadow: 0 22px 55px rgba(0, 0, 0, .48);
    display: flex;
    flex-direction: column;
    gap: 13px;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transform: translateY(22px) scale(.97);
    transition: opacity .28s ease, transform .36s cubic-bezier(.22, 1, .36, 1), visibility 0s linear .36s;
}
#mqbNotifBanner.open {
    opacity: 1;
    visibility: visible;
    pointer-events: all;
    transform: translateY(0) scale(1);
    transition-delay: 0s;
}
@media (min-width: 1024px) {
    #mqbNotifBanner {
        left: auto;
        right: 24px;
        bottom: 24px;
        width: 372px;
        margin: 0;
    }
}
:root[data-theme="light"] #mqbNotifBanner {
    box-shadow: 0 18px 45px rgba(0, 0, 0, .16);
}
.mqb-notif-ico {
    width: 46px;
    height: 46px;
    border-radius: 14px;
    flex-shrink: 0;
    background: var(--accent-tint);
    color: var(--accent-ink);
    display: flex;
    align-items: center;
    justify-content: center;
}

/* Píldora superior de agradecimiento */
.mqb-gracias-pill {
    position: fixed;
    top: calc(16px + env(safe-area-inset-top, 0px));
    left: 14px;
    right: 14px;
    z-index: 99990;
    margin: 0 auto;
    max-width: 390px;
    overflow: hidden;
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--line);
    border-radius: 20px;
    padding: 13px 15px 15px;
    box-shadow: 0 18px 44px rgba(0, 0, 0, .46);
    display: flex;
    align-items: center;
    gap: 12px;
    cursor: pointer;
    opacity: 0;
    visibility: hidden;
    pointer-events: none;
    transform: translateY(-22px) scale(.96);
    transition: opacity .26s ease, transform .38s cubic-bezier(.22, 1, .36, 1), visibility 0s linear .38s;
}
.mqb-gracias-pill.open {
    opacity: 1;
    visibility: visible;
    pointer-events: all;
    transform: translateY(0) scale(1);
    transition-delay: 0s;
}
:root[data-theme="light"] .mqb-gracias-pill {
    box-shadow: 0 14px 36px rgba(0, 0, 0, .14);
}
.mqb-gracias-ico {
    width: 38px;
    height: 38px;
    border-radius: 12px;
    flex-shrink: 0;
    background: var(--accent-tint);
    color: var(--accent-ink);
    display: flex;
    align-items: center;
    justify-content: center;
}
.mqb-gracias-body {
    min-width: 0;
    flex: 1;
}
.mqb-gracias-title {
    margin: 0;
    font-size: 13.5px;
    font-weight: 700;
    line-height: 1.25;
}
.mqb-gracias-sub {
    margin: 2px 0 0;
    font-size: 12px;
    opacity: .76;
    line-height: 1.35;
}
.mqb-gracias-bar {
    position: absolute;
    left: 0;
    bottom: 0;
    height: 3px;
    width: 100%;
    background: var(--accent);
    transform-origin: left center;
    transform: scaleX(0);
}
.mqb-gracias-pill.open .mqb-gracias-bar {
    animation: mqbGraciasProgress 4s linear forwards;
}
/* Loader del interruptor de Notificaciones */
.mqb-notif-spin {
    display: none;
    flex-shrink: 0;
    width: 24px;
    height: 24px;
    margin: 3px 13px;
    border-radius: 50%;
    border: 2.5px solid rgba(139, 139, 150, .35);
    border-top-color: var(--accent);
    animation: mqbNotifSpin .7s linear infinite;
}
#notifMenu.cargando .mqb-notif-spin { display: block; }
#notifMenu.cargando .bio-switch { display: none; }
#notifMenu.cargando { pointer-events: none; }
@keyframes mqbNotifSpin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .mqb-notif-spin { animation-duration: 1.6s; } }
@keyframes mqbGraciasProgress {
    from { transform: scaleX(1); }
    to { transform: scaleX(0); }
}
</style>`);
  document.body.insertAdjacentHTML('beforeend', `<aside id="mqbNotifBanner" aria-live="polite">
    <div class="mqb-inst-top">
        <div class="mqb-notif-ico" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
        </div>
        <div class="mqb-inst-info">
            <span class="mqb-inst-pill">Promos y novedades</span>
            <h3 class="mqb-inst-title">Activá las notificaciones</h3>
            <p class="mqb-inst-sub">Enterate primero de promos exclusivas, combos nuevos y novedades del local.</p>
        </div>
        <button type="button" class="mqb-inst-close" id="mqbNotifClose" aria-label="Cerrar aviso">✕</button>
    </div>

    <div class="mqb-inst-actions">
        <button type="button" class="mqb-inst-later" id="mqbNotifLater">Ahora no</button>
        <button type="button" class="mqb-inst-cta" id="mqbNotifBtn">
            <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
            </svg>
            <span>Activar avisos</span>
        </button>
    </div>
</aside>

<div id="mqbGraciasHud" class="mqb-gracias-pill" role="status" aria-live="polite">
    <div class="mqb-gracias-ico" id="mqbGraciasIco" aria-hidden="true">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"/>
        </svg>
    </div>
    <div class="mqb-gracias-body">
        <p class="mqb-gracias-title" id="mqbGraciasTitle">¡Gracias! Avisos activados</p>
        <p class="mqb-gracias-sub" id="mqbGraciasSub">Ya te vamos a contar cuando salgan promos y novedades.</p>
    </div>
    <span class="mqb-gracias-bar" aria-hidden="true"></span>
</div>`);
  const banner = document.getElementById('mqbNotifBanner');

  let graciasHudTimer = null;
  const hud = document.getElementById('mqbGraciasHud');

  const SVG_OPEN = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">';
  const ICO_CHECK = SVG_OPEN + '<polyline points="20 6 9 17 4 12"/></svg>';
  const ICO_X = SVG_OPEN + '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  const TXT_ACTIVADO = { icono: ICO_CHECK, titulo: '¡Gracias! Avisos activados', sub: 'Ya te vamos a contar cuando salgan promos y novedades.' };
  const TXT_DESACTIVADO = { icono: ICO_X, titulo: 'Avisos desactivados', sub: 'Ya no te vamos a enviar promos ni novedades. Podés volver a activarlos cuando quieras.' };

  function mostrarGraciasHud(duracionMs = 4000, txt = TXT_ACTIVADO) {
    document.getElementById('mqbGraciasIco').innerHTML = txt.icono;
    document.getElementById('mqbGraciasTitle').textContent = txt.titulo;
    document.getElementById('mqbGraciasSub').textContent = txt.sub;
    clearTimeout(graciasHudTimer);
    hud.classList.remove('open');
    void hud.offsetWidth; // reinicia la barra de progreso de 4s
    hud.classList.add('open');
    graciasHudTimer = setTimeout(cerrarGraciasHud, duracionMs);
  }

  function cerrarGraciasHud() {
    clearTimeout(graciasHudTimer);
    hud.classList.remove('open');
  }
  hud.addEventListener('click', cerrarGraciasHud);

  function descartadoHacePoco() {
    const ultimo = Number(localStorage.getItem(NOTIF_DISMISS_KEY) || 0);
    return ultimo && (Date.now() - ultimo) < NOTIF_COOLDOWN_MS;
  }

  // El aviso de actualización tiene prioridad
  const hojaUpdate = document.getElementById('mqbUpdateSheet');
  const actualizando = () => !!hojaUpdate && hojaUpdate.classList.contains('active');
  if (hojaUpdate) {
    new MutationObserver(() => { if (actualizando()) banner.classList.remove('open'); })
      .observe(hojaUpdate, { attributes: true, attributeFilter: ['class'] });
  }

  function abrirBannerNotif() {
    // No se superpone con el banner de instalar la app
    const instalar = document.getElementById('mqbInstallBanner');
    if (actualizando() || descartadoHacePoco() || (instalar && instalar.classList.contains('open'))) return;
    banner.classList.add('open');
  }

  function cerrarBannerNotif(guardarCooldown) {
    banner.classList.remove('open');
    if (guardarCooldown) localStorage.setItem(NOTIF_DISMISS_KEY, String(Date.now()));
  }

  document.getElementById('mqbNotifLater').addEventListener('click', () => cerrarBannerNotif(true));
  document.getElementById('mqbNotifClose').addEventListener('click', () => cerrarBannerNotif(true));
  document.getElementById('mqbNotifBtn').addEventListener('click', async () => {
    cerrarBannerNotif(false);
    pidiendo = true;
    try {
      const permiso = await Notification.requestPermission();
      const tarjeta = tarjetaActual();
      if (permiso === 'granted' && tarjeta) {
        localStorage.removeItem(offKey(tarjeta));
        registradoPara = tarjeta;
        await registrar(tarjeta);
        mostrarGraciasHud(4000);
      } else if (permiso === 'default') {
        localStorage.setItem(NOTIF_DISMISS_KEY, String(Date.now()));
      }
    } catch (e) {
      registradoPara = null;
      console.error('No se pudo registrar para avisos:', e);
    }
    pidiendo = false;
    pintarNotif();
  });

  setInterval(() => {
    const t = tarjetaActual();
    if (!t) { cerrarBannerNotif(false); return; }
    if (Notification.permission === 'default') { if (!pidiendo) abrirBannerNotif(); return; }
    cerrarBannerNotif(false);
    if (!cambiandoNotif) pintarNotif();
    if (Notification.permission === 'granted' && !pidiendo && !apagadoPara(t) && registradoPara !== t) {
      registradoPara = t;
      registrar(t).catch(e => console.error('No se pudo registrar para avisos:', e));
    }
  }, 3000);
})();
