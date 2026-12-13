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
    <div class="mqb-gracias-ico" aria-hidden="true">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"/>
        </svg>
    </div>
    <div class="mqb-gracias-body">
        <p class="mqb-gracias-title">¡Gracias! Avisos activados</p>
        <p class="mqb-gracias-sub">Ya te vamos a contar cuando salgan promos y novedades.</p>
    </div>
    <span class="mqb-gracias-bar" aria-hidden="true"></span>
</div>`);
  const banner = document.getElementById('mqbNotifBanner');

  let graciasHudTimer = null;
  const hud = document.getElementById('mqbGraciasHud');

  function mostrarGraciasHud(duracionMs = 4000) {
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
  });

  setInterval(() => {
    const t = tarjetaActual();
    if (!t) { cerrarBannerNotif(false); return; }
    if (Notification.permission === 'default') { if (!pidiendo) abrirBannerNotif(); return; }
    cerrarBannerNotif(false);
    if (Notification.permission === 'granted' && !pidiendo && registradoPara !== t) {
      registradoPara = t;
      registrar(t).catch(e => console.error('No se pudo registrar para avisos:', e));
    }
  }, 3000);
})();
