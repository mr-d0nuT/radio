/*
 * BOTONS — els botons de tota l'app (Ràdio, Podcasts i Spoty)
 *
 * L'aspecte és a l'index.html (.btn-led): cristall, una llum LED a baix i una
 * aura del mateix color. Aquí hi ha el que fan: un mateix botó que canvia de
 * feina, i els que esborren, que demanen un segon toc en comptes d'una finestra.
 */
(function (root) {
    'use strict';

    const ESPERA = 3500;  // el que dura armat un botó d'esborrar (com l'animació .armat)
    const DOBLE_TOC = 450; // més ràpid que això no és un sí: és un doble toc

    const linia = (d, gruix = 2.3, extra = '') =>
        `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${gruix}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
    const ICO = {
        play: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round" aria-hidden="true"><path d="M9.4 6.6 18 12l-8.6 5.4z"/></svg>',
        pausa: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.6" y="5" width="4" height="14" rx="1.7"/><rect x="13.4" y="5" width="4" height="14" rx="1.7"/></svg>',
        lupa: linia('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>', 2.4),
        gira: linia('<path d="M12 3a9 9 0 1 0 9 9"/>', 2.5, ' class="gira-ico"'),
        fet: linia('<path d="M5 13l4 4L19 7"/>', 2.6),
        barreja: linia('<path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>', 2.2),
        creu: linia('<path d="M6 6l12 12M18 6L6 18"/>', 2.6),
        paperera: linia('<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l.8 12.5h9.4L17.5 7M10.2 10.8v5M13.8 10.8v5"/>', 2),
        baixa: linia('<path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14"/>'),
        carpeta: linia('<path d="M3.5 18V6.5A1.5 1.5 0 0 1 5 5h4.2l2.3 2.5H19A1.5 1.5 0 0 1 20.5 9v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z"/>', 2.1),
        carpetaMes: linia('<path d="M3.5 18V6.5A1.5 1.5 0 0 1 5 5h4.2l2.3 2.5H19A1.5 1.5 0 0 1 20.5 9v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18zM12 10.7v5.6M9.2 13.5h5.6"/>', 2.1),
        mou: linia('<path d="M3.5 18V6.5A1.5 1.5 0 0 1 5 5h4.2l2.3 2.5H19A1.5 1.5 0 0 1 20.5 9v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18zM8 13.5h7.5M12.8 10.6l2.9 2.9-2.9 2.9"/>', 2.1),
        cor: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.5S3 15 3 8.9A4.9 4.9 0 0 1 12 6.2A4.9 4.9 0 0 1 21 8.9C21 15 12 20.5 12 20.5z"/></svg>',
        taula: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><circle cx="7.7" cy="12" r="2.7"/><circle cx="16.3" cy="12" r="2.7"/><path d="M12 8.5v7"/></svg>',
        mes: linia('<path d="M12 5v14M5 12h14"/>', 2.6),
        ordre: linia('<path d="M7 4.5v15M3.6 16.1 7 19.5l3.4-3.4M13.5 6h7.5M13.5 11.5h5.4M13.5 17h3.2"/>', 2.3),
        amplia: linia('<path d="M14 4h6v6M20 4l-6.6 6.6M10 20H4v-6M4 20l6.6-6.6"/>', 2.3),
        comandaments: linia('<path d="M5.5 4v7.5M5.5 16.5V20M12 4v2.5M12 11.5V20M18.5 4v9M18.5 18v2M3 14h5M9.5 9h5M16 15.5h5"/>', 2.2),
        enllac: linia('<path d="M10 14a4 4 0 0 0 5.7 0l3.3-3.3a4 4 0 0 0-5.7-5.7L12 6.3M14 10a4 4 0 0 0-5.7 0L5 13.3A4 4 0 0 0 10.7 19L12 17.7"/>', 2.1),
        punts: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18.5" cy="12" r="2"/></svg>',
        carpetaBaixa: linia('<path d="M3.5 18V6.5A1.5 1.5 0 0 1 5 5h4.2l2.3 2.5H19A1.5 1.5 0 0 1 20.5 9v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18zM12 10.4v5.6M9.4 13.6 12 16.2l2.6-2.6"/>', 2.1),
        llapis: linia('<path d="M4.5 19.5l1-4.2L16 4.8a1.8 1.8 0 0 1 2.6 0l.6.6a1.8 1.8 0 0 1 0 2.6L8.7 18.5zM14 7l3 3"/>', 2.1),
        foto: linia('<path d="M4 8.5h3.2L9 6h6l1.8 2.5H20A1.5 1.5 0 0 1 21.5 10v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18v-8A1.5 1.5 0 0 1 4 8.5z"/><circle cx="12" cy="13.7" r="3.4"/>', 2),
        canta: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.2 21v-3.4C4.9 16.3 2.9 13.5 2.9 10.2 2.9 6 6 3 9.9 3c3.4 0 5.7 2.1 6 5.1l1.4 2.7-1.5.7v1l-2.7.9 2.5 1.2v1.3a1.6 1.6 0 0 1-1.6 1.6h-1.7V21"/><path d="M18.6 11.7a3.4 3.4 0 0 1 0 3.9M21 9.9a6.6 6.6 0 0 1 0 7.5"/></svg>',
        torna: linia('<path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 0 1-13.7 5.6L4 15.5M4 20v-4.5h4.5"/>'),
    };

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

    // Les peces del play gran del reproductor (.btn-3d), en petit
    const cristall3d = ico => `<i class="so-anell"></i><i class="so-cos"></i><i class="so-vidre"></i><span class="glif">${ICO[ico] || ''}</span>`;

    /**
     * Un botó de símbol, o de `text`. `dades` són els data-*; `classe`, estats i mides.
     * `cristall`: com el play gran, verd per sonar i taronja per aturar. `compta`: un número al costat del símbol.
     */
    function html({ cristall = false, led = '', ico, text = '', titol = text, dades = {}, classe = '', inactiu = false, premut, estil = '', compta = '' }) {
        const d = Object.entries(dades).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
        return `<button type="button"${d}${inactiu ? ' disabled' : ''}${premut === undefined ? '' : ` aria-pressed="${Boolean(premut)}"`}`
            + ` title="${esc(titol)}" aria-label="${esc(titol)}" class="btn-led${led ? ' led-' + led : ''}${text || compta ? ' led-text' : ''}`
            + `${cristall ? ' btn-3d mini ' + (ico === 'play' ? 'btn-so-play' : 'btn-so-pause') : ''}${classe ? ' ' + classe : ''}"`
            + `${estil ? ` style="${esc(estil)}"` : ''}>${text ? esc(text) : cristall ? cristall3d(ico) : ICO[ico] || ''}${compta ? `<b class="compta">${esc(compta)}</b>` : ''}</button>`;
    }

    /**
     * Dos tocs, per a pantalles que es repinten senceres: qui està armat es
     * recorda per clau, no per element. `toca` torna true quan és un sí.
     */
    function creaArmat({ ara = () => Date.now(), programa = setTimeout, anulla = clearTimeout, onCanvi = () => {} } = {}) {
        let clau = null, quan = 0, temporitzador = null;
        const desarma = () => {
            if (clau === null) return;
            anulla(temporitzador);
            clau = null;
            onCanvi();
        };
        return {
            es: k => clau === k,
            /** Mil·lisegons que fa que està armat, perquè l'animació no torni a començar en repintar. */
            fa: () => (clau === null ? 0 : ara() - quan),
            desarma,
            toca(k) {
                if (clau === k) {
                    if (ara() - quan < DOBLE_TOC) return false;
                    desarma();
                    return true;
                }
                if (clau !== null) anulla(temporitzador);
                clau = k;
                quan = ara();
                temporitzador = programa(desarma, ESPERA);
                onCanvi();
                return false;
            },
        };
    }

    /** El mateix, per a un botó que es queda al seu lloc. `text`: el que diu mentre espera el sí. */
    function dosTocs(boto, fes, text = '') {
        if (boto._armat) {
            if (Date.now() - boto._armat.quan < DOBLE_TOC) return;
            boto._armat.desfes();
            fes();
            return;
        }
        const abans = boto.innerHTML, titol = boto.title;
        const desfes = () => {
            clearTimeout(boto._armat.temps);
            boto._armat = null;
            boto.classList.remove('armat');
            boto.innerHTML = abans;
            boto.title = titol;
        };
        boto._armat = { quan: Date.now(), desfes, temps: setTimeout(desfes, ESPERA) };
        boto.classList.add('armat');
        if (boto.classList.contains('led-text')) boto.textContent = text;
        else boto.innerHTML = ICO.fet;
        if (text) boto.title = text;
    }

    /** Un «fet» d'un moment al mateix botó (copiar l'enllaç…). */
    function fetUnMoment(boto) {
        if (boto._fet) return;
        const abans = boto.innerHTML;
        boto._fet = true;
        boto.classList.add('led-verd', 'encen');
        boto.innerHTML = ICO.fet;
        setTimeout(() => {
            boto._fet = false;
            boto.classList.remove('led-verd', 'encen');
            boto.innerHTML = abans;
        }, 1400);
    }

    const Botons = { ICO, html, creaArmat, dosTocs, fetUnMoment };
    root.Botons = Botons;
    if (typeof module !== 'undefined' && module.exports) module.exports = Botons;
})(typeof window !== 'undefined' ? window : globalThis);
