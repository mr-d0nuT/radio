/*
 * DJ, DE COSTAT — amb la pantalla dreta els comandaments queden massa petits: una animació diu que es giri
 *
 * Als telèfons i a les tauletes. Mesurat en una de 800 × 1280: dreta, les rodes fan 23 px; de costat, 36, i a la
 * llista hi caben la meitat més de cançons. En una finestra partida girar-la no hi faria res i no surt. La música no
 * s'atura. Si el gir està bloquejat, amb un toc es gira sola on el navegador en sap.
 */
(function (root) {
    'use strict';
    const DRET = '(orientation:portrait) and (max-device-aspect-ratio:1/1) and (pointer:coarse)';

    const vinil = c => `<i class="gr-vinil ${c}"><u></u></i>`;
    const barres = '<i class="gr-eq">' + '<u></u>'.repeat(5) + '</i>';
    const html = (t, pot) => `<div class="dj-gira" role="status"${pot ? ' data-pot="1"' : ''}>
        <div class="gr-escena" aria-hidden="true">
            <i class="gr-halo"></i><i class="gr-ona"></i><i class="gr-ona dos"></i>
            <svg class="gr-arc" viewBox="0 0 300 300" fill="none" stroke-linecap="round" stroke-linejoin="round"><defs><linearGradient id="gr-g" x1="1" y1="0" x2="0" y2="1"><stop stop-color="#4fb4ff"/><stop offset=".5" stop-color="#b56bff"/><stop offset="1" stop-color="#ff7a4d"/></linearGradient></defs>
                <g stroke="url(#gr-g)" stroke-width="5"><path class="gr-cua" pathLength="100" d="M239 61A126 126 0 0 0 61 61"/><path class="gr-punta" d="M64 36L60 62L86 64"/><path class="gr-cua" pathLength="100" d="M61 239A126 126 0 0 0 239 239"/><path class="gr-punta" d="M236 264L240 238L214 236"/></g></svg>
            <div class="gr-mobil"><i class="gr-cos"></i><div class="gr-pantalla">
                <div class="gr-dret">${vinil('')}${vinil('')}</div>
                <div class="gr-ajagut">${vinil('a')}<span>${barres}<i class="gr-creu"></i></span>${vinil('b')}</div>
                <i class="gr-reflex"></i></div></div>
        </div>
        <b>${t.gira}</b><small>${t.giraSub}</small>${pot ? `<em>${t.giraToca}</em>` : ''}
    </div>`;

    /** S'ha canviat d'idioma: els mateixos textos, al seu lloc, sense tornar a començar l'animació. */
    function textos(el, t) {
        for (const [q, x] of [['b', t.gira], ['small', t.giraSub], ['em', t.giraToca]]) { const e = el.querySelector('.dj-gira>' + q); if (e) e.textContent = x; }
    }

    // Tot es mou amb transform i opacity: al telèfon ho fa la gràfica i no costa res
    const ESTIL = `
.dj-gira{position:absolute;inset:0;z-index:40;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:0 24px 7vh;text-align:center;overflow:hidden;color:#fff;background:radial-gradient(90% 55% at 50% 42%,#1d1f3d,#0b0b11 75%);opacity:0;visibility:hidden;transition:opacity .35s,visibility .35s;-webkit-user-select:none;user-select:none}
.dj-gira :is(i,u){display:block;font-style:normal;text-decoration:none}
.dj-gira>b{font-size:30px;font-weight:800;line-height:1.1;letter-spacing:-.01em;background:linear-gradient(100deg,#6cc3ff 10%,#fff 45%,#ff9a6e 90%);-webkit-background-clip:text;background-clip:text;color:transparent}
.dj-gira>small{font-size:15px;opacity:.72;max-width:30ch;line-height:1.35}
.dj-gira>em{font-style:normal;font-size:13px;font-weight:700;margin-top:14px;padding:9px 18px;border-radius:99px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.07)}
.gr-escena{position:relative;width:min(80vw,310px);aspect-ratio:1;margin-bottom:12px;perspective:900px}
.gr-escena>*{position:absolute;inset:0;margin:auto}
.gr-escena>.gr-halo{inset:-22%;background:radial-gradient(circle closest-side at 37% 50%,rgba(79,180,255,.6),transparent),radial-gradient(circle closest-side at 63% 50%,rgba(255,122,77,.6),transparent);opacity:.35}
.gr-ona{width:62%;height:62%;border-radius:50%;border:2px solid rgba(160,200,255,.8);opacity:0}
.gr-arc{width:100%;height:100%;overflow:visible}.gr-cua{stroke-dasharray:100;stroke-dashoffset:100}.gr-punta{opacity:0}
.gr-mobil{width:37%;height:74%;transform-style:preserve-3d}
.gr-cos,.gr-pantalla{position:absolute;border-radius:22px}
.gr-cos{inset:0;background:linear-gradient(145deg,#8d93a6,#2a2d3a 30%,#14151d 60%,#6b7186);box-shadow:0 22px 44px rgba(0,0,0,.65),inset 0 0 0 1px rgba(255,255,255,.25)}
.gr-pantalla{inset:5px;border-radius:18px;overflow:hidden;background:#07080f}
.gr-pantalla>*{position:absolute;inset:0;margin:auto}
.gr-dret{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;filter:grayscale(1);opacity:.5}.gr-dret .gr-vinil{width:46%}
.gr-ajagut{width:206%;height:48%;left:-53%!important;right:-53%!important;display:flex;align-items:center;justify-content:center;gap:4%;transform:rotate(90deg);opacity:0}.gr-ajagut .gr-vinil{width:36%}
.gr-ajagut>span{display:flex;flex-direction:column;align-items:center;gap:7px;width:13%}
.gr-vinil{position:relative;aspect-ratio:1;border-radius:50%;--c:150,150,165;background:radial-gradient(circle,#07080f 0 5%,rgb(var(--c)) 6% 30%,#15161f 31%),#15161f;box-shadow:0 0 0 2px rgba(var(--c),.9),0 0 18px rgba(var(--c),.55)}
.gr-vinil.a{--c:79,180,255}.gr-vinil.b{--c:255,122,77}
.gr-vinil u{position:absolute;inset:0;border-radius:50%;background:conic-gradient(rgba(255,255,255,.5),transparent 14% 50%,rgba(255,255,255,.35) 52%,transparent 64%);-webkit-mask:radial-gradient(circle,transparent 31%,#000 32%);mask:radial-gradient(circle,transparent 31%,#000 32%)}
.gr-eq{display:flex!important;align-items:flex-end;gap:2px;height:26px;width:100%}.gr-eq u{flex:1;height:100%;border-radius:2px;background:linear-gradient(#ff5a7a,#ffd34d 40%,#4ade80);transform-origin:bottom;transform:scaleY(.4)}
.gr-creu{width:100%;height:5px;border-radius:3px;background:linear-gradient(90deg,#4fb4ff,#ff7a4d)}
.gr-reflex{background:linear-gradient(115deg,transparent 40%,rgba(255,255,255,.28) 50%,transparent 60%);transform:translateX(-120%)}
@media ${DRET}{
  .dj-gira{opacity:1;visibility:visible}.dj-gira~#dj,#dj:has(~.dj-gira){visibility:hidden}
  .gr-mobil{animation:grGira 4.4s cubic-bezier(.45,0,.2,1) infinite}
  .gr-dret{animation:grDret 4.4s infinite}.gr-ajagut{animation:grAjagut 4.4s infinite}
  .gr-cua{animation:grCua 4.4s infinite}.gr-punta{animation:grPunta 4.4s infinite}
  .gr-ona{animation:grOna 4.4s ease-out infinite}.gr-ona.dos{animation-delay:.16s}
  .gr-halo{animation:grHalo 4.4s infinite}.gr-reflex{animation:grReflex 4.4s infinite}
  .gr-ajagut .gr-vinil u{animation:grVinil 1.6s linear infinite}
  .gr-eq u{animation:grEq .46s ease-in-out infinite alternate}.gr-eq u:nth-child(2){animation-delay:-.31s}.gr-eq u:nth-child(3){animation-delay:-.12s}.gr-eq u:nth-child(4){animation-delay:-.4s}.gr-eq u:nth-child(5){animation-delay:-.22s}
}
@keyframes grGira{0%,10%{transform:none}13%{transform:rotate(4deg)}17%{transform:rotate(7deg) scale(.97)}30%{transform:rotate(-52deg) rotateY(26deg) scale(1.06)}38%{transform:rotate(-97deg) scale(1.04)}43%,84%{transform:rotate(-90deg)}96%,100%{transform:none}}
@keyframes grDret{0%,20%{opacity:.5}32%,86%{opacity:0}96%,100%{opacity:.5}}
@keyframes grAjagut{0%,26%{opacity:0}40%,84%{opacity:1}92%,100%{opacity:0}}
@keyframes grCua{0%,14%{stroke-dashoffset:100;opacity:1}36%,60%{stroke-dashoffset:0;opacity:1}74%,100%{stroke-dashoffset:0;opacity:0}}
@keyframes grPunta{0%,32%{opacity:0}38%,60%{opacity:1}74%,100%{opacity:0}}
@keyframes grOna{0%,38%{opacity:0;transform:scale(.7)}40%{opacity:.9}66%,100%{opacity:0;transform:scale(1.75)}}
@keyframes grHalo{0%,28%{opacity:.25;transform:scale(.9)}42%{opacity:1;transform:scale(1.08)}56%{opacity:.7;transform:scale(1)}70%{opacity:.95;transform:scale(1.05)}90%,100%{opacity:.25;transform:scale(.9)}}
@keyframes grReflex{0%,44%{transform:translateX(-120%)}62%,100%{transform:translateX(120%)}}
@keyframes grVinil{to{transform:rotate(1turn)}}@keyframes grEq{from{transform:scaleY(.2)}to{transform:scaleY(1)}}
@media (prefers-reduced-motion:reduce){.dj-gira *{animation:none!important}.gr-mobil{transform:rotate(-90deg)}.gr-ajagut{opacity:1}.gr-dret{opacity:0}.gr-cua{stroke-dashoffset:0}.gr-punta{opacity:1}}`;

    const orienta = () => root.screen && root.screen.orientation;
    /** Es pot girar des d'aquí? Cal pantalla completa i un navegador que en sàpiga: el Chrome d'Android, sí; l'iPhone, no. */
    function potGirar(natiu) {
        const e = root.document && root.document.documentElement;
        return Boolean(!natiu && e && e.requestFullscreen && orienta() && orienta().lock);
    }
    let girada = false;
    async function gira() {
        try {
            if (!root.document.fullscreenElement) await root.document.documentElement.requestFullscreen({ navigationUI: 'hide' });
            await orienta().lock('landscape'); girada = true;
        } catch {}
        return girada;
    }
    /** En sortir dels plats, el telèfon torna a manar. */
    function deixa() {
        if (!girada) return;
        girada = false;
        try { orienta().unlock(); if (root.document.fullscreenElement) root.document.exitFullscreen().catch(() => {}); } catch {}
    }

    const api = { DRET, ESTIL, html, textos, potGirar, gira, deixa };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJGira = api;
})(typeof window !== 'undefined' ? window : globalThis);
