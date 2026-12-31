/*
 * DJ, DE LA MALETA AL PLAT — la llista s'obre on hi ha la mescla, i les cançons s'arrosseguen fins al plat
 *
 * Els plats sempre es veuen. En agafar una cançó la llista s'aparta, tornen els mandos, i el disc segueix el dit fins al plat
 * que es vulgui. Deixat enlloc, la llista torna a sortir.
 */
(function (root) {
    'use strict';
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));
    const PREMUDA = 400, VORA = 36;
    const AMPLE = 138, ALT = 180;                          // menys d'això no s'hi pot triar
    const ESTRETA = 300, PRIMA = 180;                      // per sota, la llista s'estreny (vegeu ESTIL)

    /**
     * Què vol fer el dit: 'porta' (se l'emporta), 'corre' (fa córrer la llista) o null, encara no se sap.
     * `nansa`: l'ha agafada per la portada o pels punts, i ratolí: allà cap moviment no fa córrer res.
     */
    function gest(dx, dy, nansa) {
        if (Math.hypot(dx, dy) < (nansa ? 6 : 10)) return null;
        return nansa || Math.abs(dx) > Math.abs(dy) * 1.2 ? 'porta' : 'corre';
    }

    /** A quin plat ha caigut: 0, 1 o -1. Just al costat també hi val: el dit no veu la vora. */
    function platSota(rects, x, y) {
        const lluny = rects.map(r => Math.hypot(Math.max(r.left - x, x - r.right, 0), Math.max(r.top - y, y - r.bottom, 0))), prop = Math.min(...lluny);
        return prop <= VORA ? lluny.indexOf(prop) : -1;
    }

    /**
     * On va la llista: clavada a la mescla, `m` { x, y, w, h }, dins de `W` × `H`. Només creix si no arriba al mínim
     * que s'hi pot triar; si el teclat tapa la part de baix (`visible`), puja.
     */
    function lloc(m, W, H, visible = H) {
        const baix = Math.min(H, visible), w = Math.min(W, Math.max(m.w, AMPLE)), h = Math.min(baix, Math.max(Math.min(m.h, baix), ALT));
        return { x: Math.round(lim(m.x + m.w / 2 - w / 2, 0, W - w)), y: Math.round(lim(m.y + m.h - h, 0, baix - h)), w: Math.round(w), h: Math.round(h) };
    }

    /** El cos de lletra dels noms, en px, segons l'ample d'una columna de la llista: s'ha de llegir i hi ha de cabre el títol. */
    const lletra = ample => Math.round(lim(9.6 + ample * .0135, 11.5, 16) * 10) / 10;

    const ESTIL = `
/* La mida de tot surt de --fl, que segueix l'ample de la columna: a sobre de la mescla, al costat, a sota o a tota la pantalla */
#dj .dj-llista :is(.dj-plega,.dj-fila,.dj-diu) b{font-size:var(--fl,13px)}#dj .dj-llista :is(.dj-plega,.dj-fila,.dj-diu) small{font-size:max(10px,calc(var(--fl,13px)*.8))}
#dj .dj-llista .dj-ordre,#dj .dj-llista .dj-fila>em,#dj .dj-llista .dj-avis{font-size:var(--fl,13px)}#dj .dj-llista .prisma input::placeholder{font-size:calc(var(--fl,13px)*1.12)}
.dj-nansa{display:none;flex:none;width:26px;align-self:stretch;cursor:grab;touch-action:none;opacity:.4;background:radial-gradient(circle,#fff 1.4px,transparent 1.9px) center/7px 7px;-webkit-mask:linear-gradient(#000,#000) center/14px 21px no-repeat;mask:linear-gradient(#000,#000) center/14px 21px no-repeat}
.dj-fila{touch-action:pan-y;cursor:grab}.dj-fila>:is(img,s){touch-action:none;-webkit-user-drag:none}
#dj.tria .dj-llista,#dj.hw.tria .dj-llista{position:absolute;grid-area:auto;inset:auto;left:var(--lx,8px);top:var(--ly,8px);width:var(--lw,auto);height:var(--lh,auto);z-index:20;display:flex;background:rgba(13,14,22,.95);border-color:rgba(255,255,255,.2);box-shadow:0 18px 50px rgba(0,0,0,.7),0 0 0 1px #000;transition:opacity .16s,transform .16s}
#dj.gran .dj-llista,#dj.hw.gran .dj-llista{position:absolute;grid-area:1/1/-1/-1;inset:8px 12px;width:auto;height:auto;z-index:20;display:flex;background:rgba(14,14,24,.97)}
#dj:is(.tria,.gran) :is(.dj-tanca,.dj-gran){display:inline-flex!important}
#dj.tria:not(.gran) .dj-llista{animation:djobre .18s ease-out}
@keyframes djobre{from{opacity:0;transform:scale(.96)}}
#dj.porta:is(.tria,.gran) .dj-llista{opacity:0;transform:scale(.92);pointer-events:none;transition:opacity .16s,transform .16s}
#dj.tria:not(.gran) .dj-nansa{display:block}#dj.tria:not(.gran) .dj-fila :is([data-dj-posa],.dj-llapis){display:none}
/* A la mida de la mescla, la segona ratlla: AUTO a l'esquerra i els altres botons a la dreta, que no es mouen quan surt o s'amaga */
@media not all and (orientation:landscape) and (max-height:560px){#dj.tria:not(.gran) .dj-cerca .dj-tria{display:contents}#dj.tria:not(.gran) .dj-diu{flex:1 1 calc(100% - 176px)}#dj.tria:not(.gran) .dj-cerca{justify-content:flex-end}#dj.tria:not(.gran) .dj-comenca{--s:54px;order:1;margin:2px auto 4px 8px}#dj.tria:not(.gran) :is(.dj-carpeta,.dj-mes,.dj-gran){order:2}#dj.tria:not(.gran) .prisma{order:-1;flex-basis:100%}}
@media (orientation:landscape) and (max-height:560px){#dj.tria:not(.gran) .dj-cerca .prisma{flex:1 1 60px;margin:4px;order:-3}#dj.tria:not(.gran) .dj-cerca .dj-gran{order:-2}#dj.tria:not(.gran) .dj-tria{flex-basis:100%}#dj.tria:not(.gran) :is(.dj-carpeta,.dj-mes){display:none}#dj.tria:not(.gran) .dj-comenca{--s:42px;margin:0 6px}#dj.tria:not(.gran) .dj-cerca .prisma input{height:30px}}
#dj.tria:not(.gran) .dj-files{grid-template-columns:minmax(0,1fr)}
/* Clavada a la mescla: res no en surt */
#dj.tria:not(.gran) .dj-llista{padding:5px;gap:5px;border-radius:5px;overflow:hidden;background:rgb(13,14,22);box-shadow:0 0 0 1px #000}
/* Estreta, la capçalera a dues ratlles: a dalt es busca, a sota es tria i s'engega */
#dj.estreta.tria:not(.gran) :is(.dj-cerca,.dj-tria){gap:4px}
@media not all and (orientation:landscape) and (max-height:560px){#dj.estreta.tria:not(.gran) .dj-cerca .prisma{order:-2;flex:1 1 calc(100% - 114px)}#dj.estreta.tria:not(.gran) :is(.dj-carpeta,.dj-mes,.dj-gran){order:-1}#dj.estreta.tria:not(.gran) .dj-diu{flex:1 1 30px}}
#dj.estreta.tria:not(.gran) .dj-cerca .prisma{margin:2px;border-radius:11px}#dj.estreta.tria:not(.gran) .dj-cerca .prisma-cos{padding-left:8px;border-radius:9px}
#dj.estreta.tria:not(.gran) .dj-cerca .prisma-aura{inset:-1px;filter:blur(3px)}#dj.estreta.tria:not(.gran) .dj-cerca .prisma input{height:28px;padding:0 4px 0 6px;font-size:16px;text-overflow:ellipsis}
#dj.estreta.tria:not(.gran) .dj-cerca .btn-led{height:30px;min-height:30px}#dj.estreta.tria:not(.gran) .dj-cerca .btn-led:not(.dj-ordre){width:30px;min-width:30px;padding:0}
#dj.estreta.tria:not(.gran) .dj-diu i{bottom:-4px;left:3px;right:3px}#dj.estreta.tria:not(.gran) .dj-ordre{padding:0 .7em;border-radius:9px}#dj.estreta.tria:not(.gran) .dj-comenca{--s:36px;margin:0 2px}
#dj.estreta.tria:not(.gran) .dj-diu{padding:0;text-align:center}#dj.estreta.tria:not(.gran) .dj-diu b{font-size:0}#dj.estreta.tria:not(.gran) .dj-diu b::before{content:attr(data-n);font-size:calc(var(--fl,13px)*1.25);font-variant-numeric:tabular-nums}#dj.estreta.tria:not(.gran) .dj-diu small{display:none}
#dj .dj-cap{gap:0}#dj .dj-plega{gap:7px}#dj .dj-plega svg{width:26px;height:28px;padding:6px;border-radius:7px;opacity:.9;background:rgba(255,255,255,.1);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
/* Sense botó de marcar: tota la fila ho és. Encesa, triada; la fletxa de les llistes, a part, les obre */
#dj .dj-files .dj-marca{position:absolute;width:1px;min-width:1px;height:1px;min-height:1px;padding:0;opacity:0;overflow:hidden;pointer-events:none}
#dj .dj-files :is(img,s){width:32px;height:32px;border-radius:5px}
#dj :is(.dj-cap,.dj-fila){--v:255,255,255;position:relative;overflow:hidden;min-height:44px;padding:4px 6px 4px 10px;border-radius:9px;cursor:pointer;border:1px solid rgba(var(--v),.13);background:linear-gradient(180deg,rgba(255,255,255,.075),rgba(255,255,255,.025));box-shadow:inset 0 1px 0 rgba(255,255,255,.07);-webkit-tap-highlight-color:transparent}
#dj :is(.dj-cap,.dj-fila)::before{content:'';position:absolute;left:3px;top:20%;bottom:20%;width:3px;border-radius:3px;background:rgba(var(--v),.2)}
#dj :is(.dj-cap,.dj-fila):active{filter:brightness(1.35)}
#dj :is(.dj-cap,.dj-fila):is(.triada,.mig){--v:61,232,130}#dj .mig::before{background:linear-gradient(rgb(var(--v)) 50%,rgba(255,255,255,.2) 50%)}
#dj :is(.dj-cap,.dj-fila).triada{border-color:rgba(var(--v),.62);background:linear-gradient(180deg,rgba(var(--v),.32),rgba(var(--v),.13)),rgb(12,26,20);box-shadow:inset 0 1px 0 rgba(255,255,255,.18),inset 0 0 14px rgba(var(--v),.16)}
#dj :is(.dj-cap,.dj-fila).triada::before{top:12%;bottom:12%;background:rgb(var(--v));box-shadow:0 0 7px rgb(var(--v))}
#dj .dj-cap.obert{position:sticky}#dj .dj-cap.obert:not(.triada){background:linear-gradient(180deg,rgb(38,42,56),rgb(24,26,36))}
#dj .dj-fila{gap:7px}#dj .dj-nansa{width:14px}#dj .dj-fila>em{min-width:1.3em}
#dj .dj-files :is(.dj-cap,.dj-fila).ara,#dj .dj-sec.cau>.dj-cap{border-color:#ffd600;box-shadow:inset 0 0 0 1px #ffd600}
#dj :is(.dj-plega,.dj-fila) b{line-height:1.15;white-space:normal;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
#dj.prima.tria:not(.gran) .dj-cerca .dj-tanca,#dj.prima.tria:not(.gran) .dj-diu,#dj.prima.tria:not(.gran) .dj-files :is(img,s,.dj-nansa){display:none!important}#dj.prima.tria:not(.gran) .dj-tria{justify-content:space-between}
#dj.punxa:not(.tria):not(.gran):not(.costat) .dj-llista{display:none}#dj.punxa .dj-obre{display:inline-flex!important}
@media (min-height:700px) and (min-width:700px){#dj.punxa:not(.hw){grid-template-rows:38px minmax(90px,14%) minmax(0,1fr) 0}}
.dj-zona{position:fixed;z-index:9990;pointer-events:none;border-radius:14px;box-shadow:inset 0 0 0 2px rgba(var(--c),.75),inset 0 0 40px rgba(var(--c),.3);background:rgba(var(--c),.07);animation:djzona .2s ease-out;transition:background .12s,box-shadow .12s}
.dj-zona i{position:absolute;border-radius:50%;border:4px dashed rgba(var(--c),.95);filter:drop-shadow(0 0 9px rgba(var(--c),.9));animation:djgira 9s linear infinite}
.dj-zona.sobre{background:rgba(var(--c),.24);box-shadow:inset 0 0 0 4px rgb(var(--c)),inset 0 0 90px rgba(var(--c),.6),0 0 34px rgba(var(--c),.55)}.dj-zona.sobre i{animation-duration:2.2s;border-width:6px}
.dj-zona.no{--c:120,120,130!important;opacity:.55}.dj-zona.no i{display:none}
@keyframes djzona{from{opacity:0}}@keyframes djgira{to{transform:rotate(360deg)}}
.dj-porta{position:fixed;left:0;top:0;z-index:9999;pointer-events:none;width:104px;margin:-52px 0 0 -52px;--c:255,214,0}
.dj-porta>u{display:grid;place-items:center;width:104px;height:104px;border-radius:50%;text-decoration:none;background:repeating-radial-gradient(circle,#17171c 0 2px,#09090c 2px 4px);box-shadow:0 0 0 2px rgba(var(--c),.95),0 0 26px rgba(var(--c),.65),0 16px 34px rgba(0,0,0,.75);animation:djgira 1.8s linear infinite;transition:box-shadow .12s}
.dj-porta>u>i{width:50px;height:50px;border-radius:50%;background:#333 center/cover}
.dj-porta>b{position:absolute;top:110px;left:50%;transform:translateX(-50%);max-width:210px;width:max-content;padding:3px 9px;border-radius:9px;font-size:12px;font-weight:700;color:#fff;background:rgba(0,0,0,.85);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dj-porta.cau{transition:transform .22s cubic-bezier(.3,.7,.3,1),opacity .22s}.dj-porta.cau>b{display:none}
@media (prefers-reduced-motion:reduce){.dj-zona i,.dj-porta>u,#dj.tria:not(.gran) .dj-llista{animation:none}}
#dj.punxa .dj-lupa{visibility:hidden}
#dj .dj-lupa{display:none}`;

    /**
     * Escolta la llista de `el`. `canco(fila)`: la cançó, o null. `plats()`: [{ r, disc, no }], on es pot deixar. `agafa()`: s'ha
     * agafat; `deixa(d, canco)`: s'ha deixat al plat `d`, o enlloc (-1). `ocupat()`: una altra mà ja la té (canviant-la de lloc).
     */
    function creaPorta(el, { canco, plats, colors, agafa = () => {}, deixa = () => {}, ocupat = () => false, doc = el.ownerDocument, win = root }) {
        let p = null, m = null, acabada = false;          // p: premuda i prou; m: ja la porta

        function prem(e, x, y, id, ratoli) {
            if (p || m) return;
            const fila = e.target.closest && e.target.closest('.dj-fila');
            if (!fila || e.target.closest('button,input') || !canco(fila)) return;
            p = { fila, x, y, id, nansa: ratoli || Boolean(e.target.closest('.dj-nansa,.dj-fila>img,.dj-fila>s')) };
            // Les que es poden canviar de lloc tenen la seva pròpia premuda llarga (tracks.js), que la passa aquí en sortir de la llista
            const una = p;
            p.temps = win.setTimeout(() => { if (p === una && !m && !fila.dataset.trkMou) comenca(fila, p.x, p.y, id); }, PREMUDA);
        }

        function solta() { if (p) win.clearTimeout(p.temps); p = null; }

        function comenca(fila, x, y, id) {
            const c = canco(fila);
            if (!c || m) return false;
            if (id === undefined) id = p ? p.id : undefined;
            solta();
            const img = fila.querySelector('img,s'), g = doc.createElement('div');
            g.className = 'dj-porta';
            g.innerHTML = '<u><i></i></u><b></b>';
            const cara = g.querySelector('i');
            if (img && img.currentSrc) cara.style.backgroundImage = `url("${img.currentSrc.replace(/["\\\n]/g, '')}")`; else if (img) cara.style.background = img.style.background;
            g.querySelector('b').textContent = c.titol;
            const xs = plats().map((q, d) => {
                const z = doc.createElement('div');
                z.className = 'dj-zona' + (q.no ? ' no' : '');
                z.style.cssText = `--c:${colors[d].join()};left:${q.r.left}px;top:${q.r.top}px;width:${q.r.width}px;height:${q.r.height}px`;
                if (q.disc) { const i = doc.createElement('i'); i.style.cssText = `left:${q.disc.left - q.r.left}px;top:${q.disc.top - q.r.top}px;width:${q.disc.width}px;height:${q.disc.height}px;box-sizing:border-box`; z.appendChild(i); }
                doc.body.appendChild(z);
                return { ...q, z };
            });
            doc.body.appendChild(g);
            m = { g, xs, c, id, d: -1 };
            try { if (win.navigator.vibrate) win.navigator.vibrate(18); } catch {}
            agafa(c);
            segueix(x, y);
            return true;
        }

        function segueix(x, y) {
            const d = platSota(m.xs.map(q => q.r), x, y);
            m.x = x; m.y = y;
            m.g.style.transform = `translate(${x}px,${y}px)`;
            if (d === m.d) return;
            m.xs.forEach((q, i) => q.z.classList.toggle('sobre', i === d));
            m.g.style.setProperty('--c', d < 0 ? '255,214,0' : m.xs[d].no ? '120,120,130' : colors[d].join());
            if (d >= 0 && !m.xs[d].no) try { if (win.navigator.vibrate) win.navigator.vibrate(8); } catch {}
            m.d = d;
        }

        function acaba(val) {
            solta();
            if (!m) return;
            const { g, xs, c } = m, d = val ? m.d : -1, on = d >= 0 && !xs[d].no && xs[d].disc;
            m = null;
            xs.forEach(q => q.z.remove());
            if (on) {
                g.classList.add('cau');
                g.style.transform = `translate(${on.left + on.width / 2}px,${on.top + on.height / 2}px) scale(${(on.width / 104).toFixed(2)})`;
                g.style.opacity = 0;
                win.setTimeout(() => g.remove(), 240);
            } else g.remove();
            acabada = true;                               // el clic que ve en deixar-la anar no ha de tocar res
            win.setTimeout(() => { acabada = false; }, 60);
            deixa(d, c);
        }

        function mou(e, x, y) {
            if (m) { if (e.cancelable) e.preventDefault(); segueix(x, y); return; }
            if (!p || ocupat()) return;
            const q = gest(x - p.x, y - p.y, p.nansa);
            if (q === 'corre') solta();
            else if (q === 'porta' && comenca(p.fila, x, y, p.id) && e.cancelable) e.preventDefault();
        }

        const meu = e => { const id = m ? m.id : p ? p.id : undefined; return id === undefined ? null : [...e.changedTouches].find(t => t.identifier === id); };
        el.addEventListener('touchstart', e => { const t = e.changedTouches[0]; prem(e, t.clientX, t.clientY, t.identifier, false); }, { passive: true });
        el.addEventListener('touchmove', e => { const t = meu(e); if (t) mou(e, t.clientX, t.clientY); }, { passive: false });
        el.addEventListener('touchend', e => { if (!meu(e)) return; if (m && e.cancelable) e.preventDefault(); acaba(true); });
        el.addEventListener('touchcancel', e => { if (meu(e)) acaba(false); });
        el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) prem(e, e.clientX, e.clientY, 'ratoli', true); });
        win.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && (p || m)) mou(e, e.clientX, e.clientY); });
        win.addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && (p || m)) acaba(true); });
        win.addEventListener('blur', () => acaba(false));
        el.addEventListener('dragstart', e => { if (e.target.closest('.dj-fila')) e.preventDefault(); });
        el.addEventListener('click', e => { if (acabada) { e.stopPropagation(); e.preventDefault(); } }, true);

        return { movent: () => Boolean(m), comenca, atura: () => acaba(false) };
    }

    const api = { gest, platSota, lloc, lletra, creaPorta, ESTIL, ESTRETA, PRIMA };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJPorta = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
