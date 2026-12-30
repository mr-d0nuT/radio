/*
 * DJ, DE LA MALETA AL PLAT — la llista s'obre on hi ha la mescla, i les cançons s'arrosseguen fins al plat
 *
 * Els plats sempre es veuen. En agafar una cançó la llista s'aparta, tornen els mandos, i el disc segueix el dit fins al plat
 * que es vulgui. Deixat enlloc, la llista torna a sortir.
 */
(function (root) {
    'use strict';
    const lim = (x, a, b) => Math.max(a, Math.min(b, x));
    const PREMUDA = 400, AMPLE = 290, ALT = 330, VORA = 36;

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
     * On va la llista: sobre la mescla, `m` { x, y, w, h }, dins de `W` × `H`. Si és massa petita creix fins al mínim
     * que s'hi pot triar; si el teclat tapa la part de baix (`visible`), puja.
     */
    function lloc(m, W, H, visible = H) {
        const baix = Math.min(H, visible), w = Math.min(W, Math.max(m.w, AMPLE)), h = Math.min(baix, Math.max(Math.min(m.h, baix), ALT));
        return { x: Math.round(lim(m.x + m.w / 2 - w / 2, 0, W - w)), y: Math.round(lim(m.y + m.h - h, 0, baix - h)), w: Math.round(w), h: Math.round(h) };
    }

    const ESTIL = `
.dj-nansa{display:none;flex:none;width:26px;align-self:stretch;cursor:grab;touch-action:none;opacity:.4;background:radial-gradient(circle,#fff 1.4px,transparent 1.9px) center/7px 7px;-webkit-mask:linear-gradient(#000,#000) center/14px 21px no-repeat;mask:linear-gradient(#000,#000) center/14px 21px no-repeat}
.dj-fila{touch-action:pan-y;cursor:grab}.dj-fila>:is(img,s){touch-action:none;-webkit-user-drag:none}
#dj.tria .dj-llista,#dj.hw.tria .dj-llista{position:absolute;grid-area:auto;inset:auto;left:var(--lx,8px);top:var(--ly,8px);width:var(--lw,auto);height:var(--lh,auto);z-index:20;display:flex;background:rgba(13,14,22,.95);border-color:rgba(255,255,255,.2);box-shadow:0 18px 50px rgba(0,0,0,.7),0 0 0 1px #000;transition:opacity .16s,transform .16s}
#dj.gran .dj-llista,#dj.hw.gran .dj-llista{position:absolute;grid-area:1/1/-1/-1;inset:8px 12px;width:auto;height:auto;z-index:20;display:flex;background:rgba(14,14,24,.97)}
#dj:is(.tria,.gran) :is(.dj-tanca,.dj-gran){display:inline-flex!important}
#dj.tria:not(.gran) .dj-llista{animation:djobre .18s ease-out}
@keyframes djobre{from{opacity:0;transform:scale(.96)}}
#dj.porta:is(.tria,.gran) .dj-llista{opacity:0;transform:scale(.92);pointer-events:none;transition:opacity .16s,transform .16s}
#dj.tria:not(.gran) .dj-nansa{display:block}#dj.tria:not(.gran) .dj-fila :is([data-dj-posa],.dj-llapis){display:none}
#dj.tria:not(.gran) .dj-tanca{margin-left:auto}
#dj.tria.busca-dins:not(.gran) .dj-llista{padding-top:51px}
/* A la mida de la mescla, el botó d'AUTO fa tota la segona ratlla que els altres li deixen */
@media not all and (orientation:landscape) and (max-height:560px){#dj.tria:not(.gran) .dj-cerca .dj-tria{display:contents}#dj.tria:not(.gran) .dj-diu{flex:1 1 calc(100% - 134px)}#dj.tria:not(.gran) .dj-comenca{flex:1 1 118px;order:2}#dj.tria:not(.gran) .dj-tanca{order:3}#dj.tria:not(.gran) .prisma{order:-1;flex-basis:100%}}
@media (orientation:landscape) and (max-height:560px){#dj.tria:not(.gran) .dj-cerca .prisma{flex:1 1 130px;margin:4px;order:-3}#dj.tria:not(.gran) .dj-cerca .dj-gran{order:-2}#dj.tria:not(.gran) .dj-tanca{order:-1;margin:0}#dj.tria:not(.gran) .dj-tria{flex-basis:100%}#dj.tria:not(.gran) :is(.dj-carpeta,.dj-mes){display:none}#dj.tria:not(.gran) .dj-cerca .prisma input{height:30px}}
#dj.tria:not(.gran) .dj-files{grid-template-columns:minmax(0,1fr)}
#dj.punxa:not(.tria):not(.gran) .dj-llista{display:none}#dj.punxa .dj-obre{display:inline-flex!important}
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
.dj-busca{display:none}
body.al-dj #dj-busca{display:block;flex:1 1 0;min-width:0;max-width:470px;align-self:center}
.dj-busca .prisma{min-width:0;margin:0 12px;padding:2px;border-radius:14px}
.dj-busca .prisma-cos{border-radius:12px;padding-left:12px;cursor:text}.dj-busca .prisma-cos svg{width:16px;height:16px;flex:none}
.dj-busca .prisma-aura{inset:-4px;border-radius:18px;filter:blur(7px)}
.dj-busca .prisma input{flex:1;min-width:0;height:32px;padding:0 10px;font-size:16px;font-weight:600;color:#fff;background:none;border:0;outline:none}
.dj-busca .prisma input::placeholder{color:rgba(255,255,255,.6)}
.dj-busca .prisma:not(:focus-within),.dj-busca .prisma:not(:focus-within) *,.dj-busca .prisma:not(:focus-within) ::before,.dj-busca .prisma:not(:focus-within) ::after{animation:none}
.dj-busca .prisma:not(:focus-within) .prisma-aura{opacity:.5}.dj-busca .prisma:not(:focus-within) .prisma-aura.dos{opacity:.25}
body:has(#dj.punxa) #dj-busca,#dj.punxa .dj-busca,#dj.punxa .dj-lupa,#dj.porta.tria .dj-busca,#dj.gran .dj-busca{visibility:hidden}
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

    const api = { gest, platSota, lloc, creaPorta, ESTIL };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.DJPorta = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
