// Notificaciones push — lado cliente (app de puntos)
const VAPID_KEY = 'BKstzQUiL8D_DMDEwu5pQL19Wp4NKOLWWI0fDczcQNT4OtDo-dBoV_saO63Oe19mvmwCLiH2h-BqZlwa_TIRWho'; // Firebase > Configuración > Cloud Messaging > Certificados push web

(function () {
  const soportado = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
    && firebase.messaging && firebase.messaging.isSupported();
  // Diagnóstico temporal: muestra en pantalla qué pasa con el registro
  function estado(msg) {
    let e = document.getElementById('push-estado');
    if (!e) {
      e = document.createElement('div');
      e.id = 'push-estado';
      e.style.cssText = 'position:fixed;top:calc(8px + env(safe-area-inset-top));left:8px;right:8px;z-index:99999;background:#111115;color:#fff;border:1px solid #ffd25a;border-radius:12px;padding:10px;font-size:12px;word-break:break-word';
      e.onclick = () => e.remove();
      document.body.appendChild(e);
    }
    e.textContent = 'Avisos: ' + msg;
  }
  estado(soportado ? 'permiso ' + Notification.permission + ', esperando sesión' : 'este navegador no los soporta');
  if (!soportado) return; // En iPhone solo existe con la app agregada a la pantalla de inicio

  let registradoPara = null;
  let pidiendo = false;
  const tarjetaActual = () => (typeof usuarioActual !== 'undefined' && usuarioActual) ? usuarioActual.tarjeta : null;

  async function registrar(tarjeta) {
    estado('registrando…');
    const reg = await navigator.serviceWorker.ready;
    const messaging = firebase.messaging();
    const opciones = { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg };
    let token = await messaging.getToken(opciones);
    // Una sola vez: descarta un token viejo que haya quedado guardado en el celular
    if (!localStorage.getItem('push_token_v2')) {
      await messaging.deleteToken();
      token = await messaging.getToken(opciones);
      localStorage.setItem('push_token_v2', '1');
    }
    await db.collection('push_tokens').doc(token).set({ tarjeta, actualizado: new Date().toISOString() });
    estado('celular registrado ✓ (tocá para cerrar)');
  }

  function mostrarInvitacion(tarjeta) {
    if (document.getElementById('push-invita') || sessionStorage.getItem('push_luego')) return;
    const caja = document.createElement('div');
    caja.id = 'push-invita';
    caja.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(90px + env(safe-area-inset-bottom));max-width:420px;margin:auto;z-index:9999;background:#111115;color:#fff;border-radius:22px;padding:16px;font-family:Poppins,sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.5)';
    caja.innerHTML = '<b style="font-size:15px">Enterate de las promos</b>'
      + '<p style="font-size:13px;color:#b5b5bf;margin:4px 0 12px">Te avisamos cuando haya ofertas y novedades.</p>'
      + '<div style="display:flex;gap:8px"><button id="push-si" style="flex:1;background:#ffd25a;color:#111;border:0;border-radius:14px;padding:11px;font-weight:600">Activar avisos</button>'
      + '<button id="push-no" style="background:transparent;color:#b5b5bf;border:0;padding:11px">Ahora no</button></div>';
    document.body.appendChild(caja);
    caja.querySelector('#push-no').onclick = () => { sessionStorage.setItem('push_luego', '1'); caja.remove(); };
    caja.querySelector('#push-si').onclick = async () => {
      caja.remove();
      pidiendo = true;
      const permiso = await Notification.requestPermission();
      pidiendo = false;
      if (permiso !== 'granted') { sessionStorage.setItem('push_luego', '1'); return; }
      registradoPara = tarjeta;
      registrar(tarjeta).catch(e => { registradoPara = null; estado('ERROR ' + (e.code || '') + ' ' + e.message); });
    };
  }

  setInterval(() => {
    const t = tarjetaActual();
    if (!t) { document.getElementById('push-invita')?.remove(); return; }
    if (Notification.permission === 'default') { if (!pidiendo) mostrarInvitacion(t); return; }
    document.getElementById('push-invita')?.remove();
    if (Notification.permission === 'granted' && registradoPara !== t) {
      registradoPara = t;
      registrar(t).catch(e => { registradoPara = null; estado('ERROR ' + (e.code || '') + ' ' + e.message); });
    }
  }, 3000);
})();
