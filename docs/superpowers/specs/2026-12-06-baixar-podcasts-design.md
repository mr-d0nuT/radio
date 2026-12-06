# Baixar podcasts per escoltar-los sense connexió — disseny

## Per què
L'usuari vol baixar qualsevol episodi de podcast per escoltar-lo sense connexió (al metro,
a l'avió) i poder esborrar el que ha baixat. «Qualsevol» inclou iVoox, molt comú a Espanya.

## Què hi ha avui i què hem comprovat (6-12-2026)
- La pàgina no s'obre sense connexió: no hi ha service worker. Tailwind i hls.js venen de CDN.
- El 90 % dels episodis deixen llegir l'àudio des del navegador (CORS a tota la cadena de
  redireccions); iVoox i arttrk no.
- L'app d'Android (Capacitor 9, 1.0) carrega `https://mr-d0nut.github.io/radio/` i ja té un
  connector natiu propi (`AltaveusPlugin`, a `Capacitor.Plugins.Altaveus`).
- El servidor local de Capacitor no serveix bé els trossos (`Range`) dels fitxers locals: no
  salta fins al byte demanat. Avançar dins un episodi desat fallaria si ens hi fiéssim.
- Capacitor fa passar les peticions del service worker pel seu servidor local
  (`resolveServiceWorkerRequests`): que l'app s'obri sense connexió s'ha de provar en un Android.
- A l'ordinador hi ha l'SDK per compilar l'APK, però no hi ha emulador.

## Enfocaments
- **A. Només web** (Cache Storage): sense APK nou, però iVoox no es pot baixar enlloc.
- **B. Web + natiu a l'app d'Android** — **triat per l'usuari.** Al navegador, com A; a l'app,
  baixa el mòbil mateix (sense CORS), així que iVoox també. Cal un APK nou (1.1).
- Descartat: un servidor intermediari per a iVoox (no n'hi ha cap; GitHub Pages és estàtic).

## Disseny

### On es desa
- **Navegador:** Cache Storage `radio-baixades`, clau `./__baixades__/<id>`; `<id>` és un hash
  curt de l'URL de l'episodi. Baixada amb `fetch` + comptador de bytes; `AbortController` per
  cancel·lar. Es demana `navigator.storage.persist()` la primera vegada.
- **App d'Android 1.1:** connector natiu nou `Baixades` (Java): `baixa({id,url})`,
  `cancela({id})`, `esborra({id})`, `llista()` → `{id, bytes}` i espai lliure; esdeveniment
  `progres` → `{id, rebut, total}` com a molt 2 per segon. Desa a
  `getFilesDir()/baixades/<id>.part` i el reanomena en acabar. Segueix les redireccions a mà
  (també https→http), fins a 10. Els `.part` que queden d'una sessió morta s'esborren en
  arrencar. La baixada continua encara que la pàgina es recarregui: `llista()` també diu quines
  són en curs, i la pàgina en torna a mostrar el progrés. Al navegador, recarregar la talla
  (no queda res a mitges: el Cache només desa la resposta sencera).
- L'app serveix els fitxers desats a `https://mr-d0nut.github.io/radio/__baixades__/<id>`,
  amb `Range` correcte (206 i salt al byte). Ho fa un `WebViewClient` propi que hereta el de
  Capacitor, i el mateix per al client del service worker. El fitxer surt del mateix origen
  que la pàgina, així que l'analitzador hi té accés (visualitzador i saltar silencis).
- **Dades de cada baixada** (títol, podcast, caràtula, data, durada, URL, bytes, quan):
  `localStorage` `baixades`. En arrencar es comprova contra el que hi ha desat de debò; el que
  falta es treu de la llista.
- **Caràtula:** es desa al mateix lloc si es deixa llegir; si no, es fa servir l'URL.
- La pàgina tria on desar: a l'app amb el connector, natiu; en un altre cas, el navegador.
  Una app 1.0 (sense el connector) va pel camí del navegador.

### Què es veu
- **A cada episodi**, al costat del ♡, un botó: ↓ per baixar; mentre baixa, l'anell amb el %
  (si se'l toca, cancel·la); baixat, ✓ groc (si se'l toca, «Esborrar la baixada?» i esborra).
- **«DESCARREGATS (n · 320 MB)»** a la barra de les preferides, en mode podcast: desplegable
  amb cada episodi (caràtula, títol, podcast, mida), que sona en tocar-lo, amb paperera a cada
  un i «Esborrar-ho tot» (amb confirmació). A sota, l'espai lliure del dispositiu si se sap.
- **Si no es pot baixar** al navegador (iVoox): «Aquest podcast només es pot baixar a l'app
  d'Android». A l'Android, amb l'enllaç a l'APK. En una app 1.0: «Actualitza l'app per baixar
  aquest podcast», amb l'enllaç.
- **Error a mitja baixada** (xarxa, espai): el botó torna a ↓ i surt un avís curt.

### Com sona un episodi baixat
- `playEpisode` mira si és baixat: si ho és, el candidat és el fitxer desat (al navegador, un
  `blob:` del Cache Storage; a l'app, `__baixades__/<id>`), encara que hi hagi connexió, i no
  gasta dades.
- L'episodi conserva la seva URL de sempre com a identitat: on anava, preferits, cançó, etc.
  no canvien.
- Amb un altaveu (Chromecast, Sonos…) s'hi envia l'URL d'internet: l'altaveu no veu el mòbil.

### Sense connexió
- Service worker `sw.js` (abast `./`): només per a la carcassa (index.html, els .js propis,
  manifest, icones, Tailwind i hls.js). Primer la xarxa; si no n'hi ha, el desat. Així les
  actualitzacions arriben com avui. No toca res més: àudio, APIs, imatges ni `__baixades__`.
- En obrir-la sense connexió, la pàgina va al mode podcast amb «Descarregats» obert.

### Fora d'abast
- Baixades programades o automàtiques (episodis nous d'un podcast), esborrar en acabar
  d'escoltar, avís de dades mòbils, baixar emissores.
- iVoox al navegador de l'ordinador o de l'iPhone.

## Proves
- `baixades.js` (pur, `node --test`): id de l'URL, mides llegibles, conciliació de la llista amb
  el desat, i el baixador web amb `fetch` i Cache falsos (progrés, cancel·lar, error, CORS).
- Estructura a `index.html` (com `escoltar-millor.test.mjs`): botó a cada episodi, desplegable,
  textos en els 10 idiomes, `sw.js` registrat i el que no ha de tocar.
- Navegador (servidor local): baixar un episodi amb CORS, escoltar-lo, avançar; aturar el
  servidor i recarregar (obre sense connexió i sona); esborrar-lo.
- Android: es compila l'APK 1.1 aquí. **Decisió meva:** l'usuari el prova al mòbil (baixar un
  iVoox, avançar-hi, mode avió, obrir l'app, sona, esborrar). Alternativa si ho prefereix:
  instal·lar aquí l'emulador d'Android (uns 2 GB de baixada) i provar-ho jo.

## El que queda per decidir a qui ho construeixi
- Format exacte de l'id (hash curt de l'URL), mida i forma de l'anell de progrés, i on va
  exactament el text d'espai lliure.
