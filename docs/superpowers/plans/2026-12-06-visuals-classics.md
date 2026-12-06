# Visuals clàssics a l'equalitzador — pla d'implementació

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cinc estils nous a l'equalitzador (clàssic, foc, oscil·loscopi, remolí, constel·lació), a la franja i a tota la pantalla amb el mòbil de costat.

**Architecture:** Un mòdul UMD nou, `visuals.js` (com `escolta.js`), amb les peces pures i una funció de dibuix per estil; `drawViz` d'`index.html` hi delega els estils nous i li passa l'espectre per bandes, els greus i la forma d'ona (real o feta a partir de l'espectre).

**Tech Stack:** JavaScript sense dependències, Canvas 2D, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-06-visuals-classics-design.md`

## Global Constraints
- Codi i comentaris en català; noms propis, sense «Winamp» enlloc del que es veu.
- Han d'anar a 44 px (`viz-gadget`), 74 px (`viz-main`) i a tota la pantalla de costat.
- Sense so (`ona` plana, bandes a 0) no peta ni dibuixa res estrany.
- L'avís en canviar continua «n / N»; els estils nous van al final de `VIZ_STYLES` (els números desats d'abans no canvien).
- `visuals.js` entra a la closca de `sw.js` (sense connexió).

## Review Focus
1. Canvi d'estil a mig fotograma o de mida de la finestra: la memòria del remolí s'ha de refer a la mida nova, no estirar la vella.
2. Finestra flotant (`viz-gadget`) i franja alhora: cada una té el seu propi estat (pics, remolí).
3. Emissora sense CORS (la majoria): l'oscil·loscopi i el remolí es mouen amb l'ona feta de l'espectre.
4. Mòbil de costat (pantalla sencera, dpr 2): el remolí no ha d'enfonsar els fotogrames.
5. Tornar d'un estil nou a un de vell (cicle): no queda rastre del remolí al canvas.

---

### Task 1: `visuals.js`, peces pures i dibuix

**Files:**
- Create: `visuals.js`
- Test: `test/visuals.test.mjs`

**Interfaces:**
- Produces (a `root.Visuals` i `module.exports`):
  - `ESTILS: ['classic', 'foc', 'oscil', 'remoli', 'constel']`
  - `colorAlcada(f: 0..1) → 'rgb(r,g,b)'` — verd (f=0) → groc (≈0.5) → vermell (f=1).
  - `mouPic(pic: {v, espera, vel}, nivell: 0..1, dt: ms) → pic` — puja de cop amb el nivell; s'aguanta `espera` ms (300); després cau accelerant.
  - `onaDeLEspectre(freq: Uint8Array, t: ms, out: Uint8Array) → out` — 128 sense so; dins [0,255]; la mateixa entrada i `t` donen la mateixa ona.
  - `dibuixa(estil, ctx, d)` amb `d = { w, h, petit, ara, bass, banda(i, n) → 0..1, ona: Uint8Array, estat: {}, creaCanvas(w, h) }` — `estat` és propi de cada canvas i de cada estil; el crida `drawViz`.

- [ ] **Step 1: proves que fallen** (`test/visuals.test.mjs`)
  - `colorAlcada(0)` és verd pur dominant (g > r), `colorAlcada(1)` vermell (r > g), `colorAlcada(0.5)` groc (r i g alts).
  - `mouPic`: nivell 0.8 sobre pic 0.2 → v 0.8; 200 ms després amb nivell 0 → encara 0.8; 600 ms després → menys de 0.8; la segona meitat de la caiguda baixa més que la primera.
  - `onaDeLEspectre`: espectre a zeros → tot 128; amb soroll → algun valor ≠ 128, tots dins [0,255]; dues crides iguals → mateixa ona; `t` diferent → ona diferent.
  - `dibuixa`: per a cada estil d'`ESTILS` i per a mides (300×44 petit, 800×74, 1600×700), amb ona plana i bandes a 0 i amb ona i bandes plenes, tres fotogrames seguits sobre un `ctx` fals que enregistra crides: no llança, i amb so fa alguna crida de dibuix (`fillRect`, `stroke`, `arc`, `drawImage`…).
  - `dibuixa('remoli')`: si canvia `w`, torna a cridar `creaCanvas` amb la mida nova.
- [ ] **Step 2:** `node --test test/visuals.test.mjs` → FAIL (no troba `../visuals.js`).
- [ ] **Step 3:** escriure `visuals.js`. Barres del clàssic i el foc: amplada ~4 px (3 a `petit`), separació 1 px, segments de 2 px amb 1 px de buit; pics 2 px gris clar. Remolí: memòria a mitja resolució; cada fotograma la torna a pintar ampliada (1.015 + 0.04·bass), girada (±0.01 rad, el signe canvia amb els cops de greus) i amb `globalAlpha` 0.9, i hi dibuixa l'ona en un to que roda amb el temps; després en fa `drawImage` al canvas. Constel·lació: ~90 punts (40 a `petit`) en hèlix al llarg de l'amplada, gir amb el temps i els greus, radi = 0.25 + 0.75·banda, mida i opacitat segons la profunditat.
- [ ] **Step 4:** `node --test test/visuals.test.mjs` → PASS; `npm test` tot verd.

### Task 2: connectar-lo a la pàgina i a `sw.js`

**Files:**
- Modify: `index.html` (script, `VIZ_STYLES`, `drawViz`, `cycleViz`)
- Modify: `sw.js` (`CLOSCA`), `test/sw.test.mjs`
- Test: `test/visuals.test.mjs` (estructura)

**Interfaces:**
- Consumes: `Visuals.ESTILS`, `Visuals.dibuixa`, `Visuals.onaDeLEspectre` (Task 1).

- [ ] **Step 1: proves que fallen**
  - `index.html` carrega `<script src="visuals.js"></script>` després de `baixades.js` i abans del codi de la pàgina.
  - `VIZ_STYLES` acaba amb els cinc d'`ESTILS`, en el mateix ordre, i els nou d'abans continuen al davant igual.
  - `drawViz` crida `Visuals.dibuixa(` i, per a l'ona, `getByteTimeDomainData(` i `Visuals.onaDeLEspectre(`.
  - `cycleViz` buida l'estat dels visuals nous.
  - `sw.js`: la closca inclou `./visuals.js` (i la prova d'instal·lació de `sw.test.mjs` ho comprova).
- [ ] **Step 2:** `npm test` → aquestes FAIL.
- [ ] **Step 3:** fer-ho. A `drawViz`: l'ona es calcula un cop per fotograma i només si l'estil la fa servir (`oscil`, `remoli`): `fontDades.getByteTimeDomainData(ona)` si hi ha senyal real, si no `Visuals.onaDeLEspectre(freqData, ara, ona)`. Branca nova abans de l'`else` del túnel: si l'estil és d'`ESTILS`, `Visuals.dibuixa(nom, ctx, {...})` amb `estat` a `vizVisuals[id][nom]` i `creaCanvas` amb `document.createElement('canvas')` del document del canvas. `cycleViz` esborra `vizVisuals`.
- [ ] **Step 4:** `npm test` → tot verd; comprovació de sintaxi dels scripts de la pàgina.

### Task 3: comprovar-ho al navegador

- [ ] Servidor local, navegador integrat: una emissora amb CORS (so real) i una sense (pintat); recórrer els 14 estils tocant la franja; captures dels cinc nous a 375 (mòbil) i a 812×375 (de costat, pantalla sencera); finestra d'escriptori.
- [ ] Rendiment: temps entre fotogrames del remolí a 812×375 amb dpr 2 (ha d'aguantar ~50 fps al Mac; anotar-ho).
- [ ] Tornar del remolí al primer estil: el canvas queda net. Cap error a la consola.
- [ ] `npm test` sencer verd abans de dir que està fet.
