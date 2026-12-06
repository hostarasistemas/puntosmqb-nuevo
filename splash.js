/* ══════════════════════════════════════════════════════════
   SPLASH v2 — Más que Burgers

   Splash.show()          → el iris se cierra sobre la pantalla (logout, TyC rechazado)
   Splash.hide()          → anillo completo + pop + chispas + iris que se abre desde el logo
   Splash.hide({instant}) → fade corto (cuando no hay sesión que cargar)

   Todo el aspecto visual vive en el <style id="mqb-splash"> de index.html.
   Acá solo está la coreografía (tiempos) y las partículas.
══════════════════════════════════════════════════════════ */
const Splash = (() => {
    /* ── Ajustes rápidos ─────────────────────────────── */
    const MIN_VISIBLE = 850;   // ms mínimos de splash (para que se aprecie la entrada)
    const DONE_TO_LEAVE = 430; // ms entre "listo" (pop + chispas) y el inicio del iris
    const LEAVE_MS    = 1000;  // duración del iris abriéndose (coincide con el CSS)
    const SHOW_MS     = 760;   // duración del iris cerrándose
    const AMBIENT     = innerWidth < 640 ? 18 : 30;  // partículas flotando
    const BURST       = 70;    // chispas al completar
    const COLORS      = ['#ffd25a', '#ffb020', '#60a5fa', '#2563eb', '#34d399'];
    /* ─────────────────────────────────────────────────── */

    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const irisOk = !!(window.CSS && CSS.registerProperty);

    let shownAt = performance.now();
    let state   = 'visible';          // visible | hiding | hidden
    let timers  = [];
    let raf     = 0;
    let canvas  = null, ctx = null, W = 0, H = 0;
    let ambient = [], burst = [];

    const el    = () => document.getElementById('global-loader');
    const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
    const rnd   = (a, b) => a + Math.random() * (b - a);
    const pick  = () => COLORS[(Math.random() * COLORS.length) | 0];

    /* ── Canvas ─────────────────────────────────────── */
    function size() {
        if (!canvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = innerWidth; H = innerHeight;
        canvas.width  = W * dpr;
        canvas.height = H * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function seedAmbient() {
        ambient = Array.from({ length: AMBIENT }, () => ({
            x: Math.random() * W, y: Math.random() * H,
            r: rnd(1, 2.6), vy: rnd(0.12, 0.45), sw: rnd(0.1, 0.5),
            ph: Math.random() * 6.28, a: rnd(0.25, 0.65), c: pick()
        }));
    }

    function frame(t) {
        ctx.clearRect(0, 0, W, H);

        for (const p of ambient) {
            p.y -= p.vy;
            p.x += Math.sin(t * 0.0006 + p.ph) * p.sw;
            if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
            ctx.globalAlpha = p.a * (0.55 + 0.45 * Math.sin(t * 0.002 + p.ph));
            ctx.fillStyle = p.c;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fill();
        }

        for (let i = burst.length - 1; i >= 0; i--) {
            const p = burst[i];
            p.x += p.vx; p.y += p.vy;
            p.vx *= 0.955; p.vy *= 0.955; p.vy += 0.05;
            p.life -= p.decay;
            if (p.life <= 0) { burst.splice(i, 1); continue; }
            ctx.globalAlpha = p.life;
            ctx.fillStyle = p.c;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.r * p.life + 0.4, 0, 6.2832); ctx.fill();
        }

        ctx.globalAlpha = 1;
        raf = requestAnimationFrame(frame);
    }

    function startFx() {
        if (reduce || !canvas) return;
        cancelAnimationFrame(raf);
        size(); seedAmbient(); burst = [];
        raf = requestAnimationFrame(frame);
    }

    function stopFx() {
        cancelAnimationFrame(raf);
        burst = [];
        if (ctx) ctx.clearRect(0, 0, W, H);
    }

    function explode() {
        if (reduce || !canvas) return;
        const cx = W / 2, cy = H / 2;
        // Corona pareja de chispas + nube aleatoria
        for (let i = 0; i < 20; i++) {
            const a = (i / 20) * 6.2832, s = 6.5;
            burst.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 3.2, life: 1, decay: 0.017, c: i % 2 ? '#ffd25a' : '#60a5fa' });
        }
        for (let i = 0; i < BURST; i++) {
            const a = Math.random() * 6.2832, s = rnd(2, 8.5);
            burst.push({ x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rnd(1.4, 3), life: 1, decay: rnd(0.013, 0.027), c: pick() });
        }
    }

    /* ── Ciclo de vida ──────────────────────────────── */
    function finish() {
        const l = el();
        if (!l) return;
        l.classList.add('hidden-loader');
        l.classList.remove('done', 'leaving', 'leaving-fast', 'entering', 'resume');
        stopFx();
        state = 'hidden';
    }

    function hide(opts = {}) {
        const l = el();
        if (!l || state !== 'visible') return;
        state = 'hiding';
        timers.forEach(clearTimeout); timers = [];

        if (opts.instant || reduce) {
            l.classList.add('leaving-fast');
            later(finish, 380);
            return;
        }

        const wait = Math.max(0, MIN_VISIBLE - (performance.now() - shownAt));
        later(() => {
            l.classList.add('done');            // anillo completo + pop + aura + ondas
            explode();
            later(() => {
                l.classList.add('leaving');     // la app se revela desde el logo
                later(finish, LEAVE_MS + 80);
            }, DONE_TO_LEAVE);
        }, wait);
    }

    function show() {
        const l = el();
        if (!l) return;
        timers.forEach(clearTimeout); timers = [];
        state = 'visible';

        // Si la página se recarga enseguida (logout), el splash sigue "puesto" sin repetir la intro
        try { sessionStorage.setItem('mqb_splash_resume', '1'); } catch (_) {}

        l.classList.remove('hidden-loader', 'done', 'leaving', 'leaving-fast', 'entering', 'resume');
        void l.offsetWidth;                     // reinicia las animaciones
        l.classList.add('entering');
        shownAt = performance.now();
        startFx();
        later(() => l.classList.remove('entering'), SHOW_MS);
    }

    /* ── Init ───────────────────────────────────────── */
    (function init() {
        const l = el();
        if (!l) return;
        canvas = l.querySelector('.splash-fx');
        ctx = canvas ? canvas.getContext('2d') : null;
        if (!irisOk) l.classList.add('no-iris');
        window.addEventListener('resize', () => { if (state !== 'hidden') size(); });
        startFx();
    })();

    return { show, hide };
})();