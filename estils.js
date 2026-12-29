/*
 * El guardià de Tailwind.
 *
 * El Tailwind que es carrega de la xarxa vigila tota la pàgina i, cada vegada que un element canvia de classe, la torna a
 * repassar sencera per si n'hi ha cap de nova. A la taula del DJ s'encenen i s'apaguen llums tota l'estona: en una tauleta
 * se li n'anava un terç del temps, i els discos s'encallaven. Com que només en fa res si la classe és nova, aquí es mira
 * abans: si totes ja s'havien vist, no se'l desperta.
 */
(function (root) {
    'use strict';

    /** Torna cal(canvis): cert si Tailwind hi ha de mirar. Davant del dubte, que miri. */
    function creaFiltre(doc) {
        const vistes = new Set();
        const full = n => n.nodeType === 1 && (n.tagName === 'STYLE' || n.tagName === 'LINK');
        return function cal(canvis) {
            if (!doc.body) return true;                   // encara es llegeix la pàgina, i ell tampoc no se'n queda res
            let si = false;
            // El que ja no és a la pàgina ell tampoc no ho veurà: no es pot donar per vist
            const mira = e => { if (e.isConnected) for (const c of e.classList) if (!vistes.has(c)) { vistes.add(c); si = true; } };
            for (const { type, target, addedNodes, removedNodes } of canvis) {
                if (type === 'attributes') { mira(target); continue; }
                for (const n of removedNodes) if (full(n)) si = true;
                for (const n of addedNodes) if (n.nodeType === 1) { if (full(n)) si = true; mira(n); for (const e of n.querySelectorAll('[class]')) mira(e); }
            }
            return si;
        };
    }

    /** Abans de carregar Tailwind: els MutationObserver que es facin d'aquí a cridar el que torna, passen pel filtre. */
    function posa(on = root) {
        const Natiu = on.MutationObserver;
        if (!Natiu) return () => {};
        on.MutationObserver = class extends Natiu {
            constructor(avisa) { const cal = creaFiltre(on.document); super((canvis, qui) => { if (cal(canvis)) avisa(canvis, qui); }); }
        };
        return () => { on.MutationObserver = Natiu; };
    }

    const api = { creaFiltre, posa };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.Estils = api;
})(typeof window !== 'undefined' ? window : globalThis);
