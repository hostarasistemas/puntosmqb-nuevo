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

  function agradecer() {
    const caja = document.createElement('div');
    caja.setAttribute('role', 'status');
    caja.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(90px + env(safe-area-inset-bottom));max-width:420px;margin:auto;z-index:9999;background:#111115;color:#fff;border-radius:22px;padding:18px;text-align:center;font-family:Poppins,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.5)';
    caja.innerHTML = '<b style="font-size:16px;color:#ffd25a">¡Gracias por activar los avisos! 🍔</b>'
      + '<p style="font-size:13px;color:#b5b5bf;margin:6px 0 0">Vas a enterarte primero de las ofertas y novedades.</p>';
    caja.onclick = () => caja.remove();
    document.body.appendChild(caja);
    setTimeout(() => caja.remove(), 6000);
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
}</style>`);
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
</aside>`);
  const banner = document.getElementById('mqbNotifBanner');

  function descartadoHacePoco() {
    const ultimo = Number(localStorage.getItem(NOTIF_DISMISS_KEY) || 0);
    return ultimo && (Date.now() - ultimo) < NOTIF_COOLDOWN_MS;
  }

  function abrirBannerNotif() {
    // No se superpone con el banner de instalar la app
    const instalar = document.getElementById('mqbInstallBanner');
    if (descartadoHacePoco() || (instalar && instalar.classList.contains('open'))) return;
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
        agradecer();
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
