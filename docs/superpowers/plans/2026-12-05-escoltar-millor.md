# Escoltar millor — pla d'implementació

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Temporitzador per dormir, velocitat i salt de silencis als podcasts, la cançó que sona (amb portada i llista ♡), i pausar i rebobinar el directe.

**Architecture:** La lògica pura va a dos mòduls UMD nous, com `salut.js` (`escolta.js`, `directe.js`), provats amb `node --test`; `index.html` només els connecta a la interfície. El motor del directe llegeix el flux amb `fetch`, el desa (30 min) i el fa sonar amb MediaSource; si no pot, l'emissora sona pel camí de sempre.

**Tech Stack:** HTML/JS sense build, Tailwind per CDN, hls.js 1.7.4, Media Source Extensions, Web Audio, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-05-escoltar-millor-design.md`

## Global Constraints
- Codi i comentaris en català; textos d'interfície als 10 idiomes (`es ca fr it de zh ja en pt ar`), afegits amb un objecte `*_TEXT` fusionat a `i18nExtra` com els altres.
- Res que ja sona no pot deixar de sonar: qualsevol fallada del motor nou torna al camí d'abans.
- WebKit (`esApple`), AirPlay (`preferNatiu`), altaveus (`desti`) i episodis no fan servir el motor del directe.
- Sense dependències noves. Scripts nous carregats just després de `salut.js`.
- `npm test` en verd a cada tasca; `node --check` de l'script en línia.
- Res es publica (push, Pages) sense el sí de l'usuari.

## Review Focus
1. Una emissora que avui sona (directe MP3/AAC amb CORS) ha de continuar sonant si `fetch` falla, si el tipus no és suportat o si el SourceBuffer peta abans de sonar.
2. ICY sense `icy-metaint` exposat: si no es troba el bloc, el flux no es pot embrutar amb bytes de metadades (es torna a demanar sense ICY).
3. Pausa llarga: no pot omplir la memòria ni el SourceBuffer (QuotaExceeded); el magatzem talla a 30 min / 60 MB.
4. Silencis amb un episodi sense CORS: l'analitzador dona zeros i no s'ha de tractar com a silenci.
5. Temporitzador amb so en un altaveu o a la finestra a part: s'ha d'aturar allà, i el volum local ha de quedar com era.

---

### Task 1: Temporitzador per dormir

**Files:** Create `escolta.js`, `test/escolta.test.mjs`. Modify `index.html` (script, botó lluna a `#player-controls`, panell, textos, lògica). Test `test/escoltar-millor.test.mjs`.

**Interfaces — Produces (escolta.js, `root.Escolta`):**
- `restant(fi: number, ara: number) -> number` (ms, ≥ 0)
- `volumFosa(restantMs: number, volInicial: number, fosaMs = 60000) -> number`
- `minutsQueden(restantMs: number) -> number` (sostre en minuts)
- `MINUTS_DORMIR = [15, 30, 45, 60, 90]`

- [ ] Tests: `restant` no és mai negatiu; `volumFosa(120000, .8) === .8`, `volumFosa(30000, .8) === .4`, `volumFosa(0, .8) === 0`; `minutsQueden(61000) === 2`, `minutsQueden(0) === 0`.
- [ ] Executar → falla (no existeix el mòdul). Implementar. Executar → passa.
- [ ] Test d'estructura: `escolta.js` es carrega després de `salut.js` i abans de l'script en línia; existeixen `programaDormir(`, `aturaTot(`, `#btn-dormir`; `aturaTot` gestiona `desti` (`togglePlayRemot`), `externaSona` i `audio.pause`; textos `dormir: '` ×10.
- [ ] Implementar a `index.html`: `obreDormir(e)`, `tancaDormir()`, `programaDormir(minuts | 'episodi')`, `cancelaDormir()`, `tickDormir()` (cada 1 s; fosa només local; restaura `audio.volume`), `aturaTot()`, `pintaDormir()` (insígnia amb minuts). Episodi: s'atura en `ended`; si es canvia a una emissora, el mode «episodi» es cancel·la.
- [ ] `npm test` i `node --check` en verd.

### Task 2: Podcasts — velocitat i salt de silencis

**Files:** Modify `escolta.js`, `test/escolta.test.mjs`, `index.html`, `test/escoltar-millor.test.mjs`.

**Interfaces — Produces:**
- `VELOCITATS = [0.8, 1, 1.25, 1.5, 1.75, 2]`; `velocitatValida(v) -> number` (fora de la llista → 1)
- `rms(mostres: Float32Array) -> number`
- `creaDetectorSilencis({ llindar = 0.008, minMs = 300, rapid = 3 }) -> { mostra(rms, ara, vel) -> boolean, estalviat() -> number (s), reinicia() }`
  - silenci actiu quan rms < llindar durant ≥ minMs; una mostra exactament 0 durant > 5 s seguits desactiva (so il·legible).
  - estalvi per mostra en silenci: `dt * (rapid / vel - 1)`.

- [ ] Tests: `velocitatValida(1.5) === 1.5`, `velocitatValida(7) === 1`; `rms` d'un senyal constant 0.5 és 0.5; detector: so → false; silenci 200 ms → false; 400 ms → true; torna el so → false; estalvi amb vel 1 i 1 s de silenci actiu ≈ 2 s; zeros 6 s → false.
- [ ] Executar → falla. Implementar. Executar → passa.
- [ ] Test d'estructura: `#btn-velocitat`, `aplicaVelocitat(`, `tickSilencis(`; `tickSilencis` comprova `audioCors`; textos `velocitat: '` ×10.
- [ ] Implementar: botó «1×» visible només amb episodi i sense `desti`; panell amb velocitats, interruptor «Saltar silencis» i temps estalviat; `localStorage` `podVelocitat`, `podSilencis`; aplicar a `playing` i `loadedmetadata` (emissores → 1); bucle de 50 ms amb `analyser.getFloatTimeDomainData` només si `audioCors` i hi ha analitzador.
- [ ] `npm test`, `node --check`.

### Task 3: La cançó que sona

**Files:** Create `directe.js`, `test/directe.test.mjs`. Modify `index.html`, `test/escoltar-millor.test.mjs`.

**Interfaces — Produces (directe.js, `root.Directe`):**
- `textIcy(bytes: Uint8Array) -> string` (UTF-8 estricte; si falla, latin1)
- `titolIcy(meta: string) -> string | null` (valor de `StreamTitle='…';`)
- `parteixTitol(text: string, nomEmissora: string) -> { artista, titol, text } | null` (null = brossa: buit, < 2 lletres, igual al nom de l'emissora, `http`/`www.`/domini)
- `muntatgeTriton(url: string) -> string | null` (`…streamtheworld.com/[api/livestream-redirect/]MUNT[_SC][.mp3|.aac]` → `MUNT`)
- `llegeixTriton(xml: string) -> { artista, titol } | null`
- `llegeixStatusJson(json, url) -> string | null`
- `llegeixId3(bytes) -> string | null` (TPE1 – TIT2; codificacions 0, 1, 3)
- `urlPortada(json) -> string | null` (resultat de la cerca d'Apple, `100x100` → `600x600`)

- [ ] Tests amb valors reals mesurats: `muntatgeTriton('https://playerservices.streamtheworld.com/api/livestream-redirect/RADIOLEAAC_SC.mp3') === 'RADIOLEAAC'`, `('https://20103.live.streamtheworld.com/LOS40_SC') === 'LOS40'`; `llegeixTriton` del XML desat de LOS40; `parteixTitol('David Bisbal,Tini - Todo es posible','Cadena Dial')` → artista/títol; `parteixTitol('Flaix FM','Flaix FM') === null`; `parteixTitol('shopify.com - Ein bisschen…','80 EXITOS') === null`; `textIcy` de `mÃ­` en UTF-8 i en latin1; ID3 TIT2+TPE1.
- [ ] Executar → falla. Implementar. Executar → passa.
- [ ] Test d'estructura: `directe.js` carregat; `consultaCanco(`, `posaCanco(`, `desaCanco(`, `#cansons-panel`, `#btn-canco-fav`; `setStatus` fa servir `cancoActual`; textos `cansons: '` ×10.
- [ ] Implementar: estat `cancoActual`; `posaCanco(text, font)` (filtra, pinta subtítol de barra i gadget, Media Session, portada); `buscaPortada` (iTunes Search, memòria per títol, la de l'emissora si no n'hi ha); `consultaCanco()` (Triton → status-json, cada 30 s / 60 s mòbil, només mentre sona, host sense CORS es recorda a la sessió); ID3 d'hls.js (`FRAG_PARSING_METADATA`); ♡ desa a `localStorage` `cansonsDesades` (≤ 200); panell amb enllaços `https://open.spotify.com/search/…` i `https://www.youtube.com/results?search_query=…`, esborrar. Netejar en canviar d'emissora.
- [ ] `npm test`, `node --check`.

### Task 4: Pausar i rebobinar el directe

**Files:** Modify `directe.js`, `test/directe.test.mjs`, `index.html`, `test/escoltar-millor.test.mjs`.

**Interfaces — Produces:**
- `trobaMetaint(bytes) -> number` (0 si no es troba)
- `creaSeparadorIcy(metaint) -> { push(bytes) -> { audio: Uint8Array, titols: string[] } }`
- `creaComptadorTrames() -> { push(bytes) -> { bytes: Uint8Array, segons: number }, tipus: 'mp3'|'aac'|null }` (només trames senceres; salta ID3 i brossa)
- `creaMagatzem({ maxSegons = 1800, maxBytes = 60e6 }) -> { afegeix(bytes, segons), inici(), fi(), troba(t) -> i, tros(i) -> {t, d, b}, mida() }`
- `creaMotor({ url, audio, fetch, MediaSource, URL, mobil, enTitol, enError }) -> { inicia(): Promise<void>, atura(), finestra() -> {inici, fi, ara}, salta(t), directe(), actiu }`

- [ ] Tests: separador amb metaint 16 i blocs partits entre trossos; `trobaMetaint` en un flux sintètic; comptador MP3 (MPEG1 L3 128 kbps 44,1 kHz: 417/418 bytes, 1152 mostres) i ADTS (44,1 kHz, 1024 mostres) amb trossos partits i brossa al davant; magatzem retalla per segons i per bytes, `troba` dona el tros que conté `t`.
- [ ] Executar → falla. Implementar. Executar → passa.
- [ ] Test d'estructura: `loadCandidate` crida `Directe.creaMotor(` només si `!esApple`, `!preferNatiu`, `candMode === 0`, no és `.m3u8` ni episodi, i té camí de tornada (`senseMotor`); hls.js amb `backBufferLength`; `syncSeek` mostra el mode directe; `#btn-enrere`, `#btn-directe`; Media Session `seekbackward`.
- [ ] Implementar el motor (fetch amb `Icy-MetaData` → sense si falla; tipus per `content-type` i per les trames; `MediaSource.isTypeSupported`; mode `sequence`; alimentar ~30 s endavant, treure el que quedi > 60 s enrere; QuotaExceeded → treure i tornar-hi; pausa: grava fins a 30 min (10 en mòbil) i talla; reconnexió interna ×3; `salta(t)` dins del buffer o refent el SourceBuffer amb `timestampOffset`).
- [ ] Connectar a `index.html`: `senseMotor` (Set d'URL on ha fallat), tornada a `audio.src` si falla abans de `playing`; títols ICY → `posaCanco`; fila de directe (−30 s, barra, «−m:ss», botó Directe) i als podcasts −15 s / +30 s; Media Session `seekbackward`/`seekforward`.
- [ ] `npm test`, `node --check`.

### Task 5: Comprovació al navegador
- [ ] Servidor local (`tools/servidor-prova.mjs`), Chrome del panell: una MP3 amb CORS sona amb el motor; pausa 20 s i reprèn on era; −30 s; Directe; una HLS pública rebobina; una emissora sense CORS sona com abans; LOS40 mostra la cançó i la portada; ♡ i panell; un podcast a 1,5× amb silencis; temporitzador amb durada curta (cridant `programaDormir(0.2)` des de la consola).
- [ ] Cap error de JS en recarregar.
