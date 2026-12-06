# Escoltar millor: temporitzador, velocitat, cançó que sona i rebobinar el directe — disseny

## Per què
L'usuari vol funcions que impressionin. De les sis que vam proposar n'ha triat quatre
(5-12-2026): temporitzador per dormir, velocitat i salt de silencis als podcasts, la cançó
que sona amb la portada i una llista de preferides, i pausar i rebobinar el directe.
Fora: globus 3D, subtítols traduïts, despertador.

## Què hem mesurat (5-12-2026, 210 emissores d'Espanya i en català, 80 podcasts top d'Espanya)
- Àudio llegible amb CORS: 95 % de les emissores (178/188 directes, 20/20 HLS).
- Títol de la cançó: el 46 % l'envien (ICY); el navegador en pot llegir un 31 %:
  ICY amb CORS i preflight acceptat, `status-json.xsl` d'Icecast amb CORS, i l'API pública
  de Triton per a StreamTheWorld (`np.tritondigital.com/public/nowplaying`, CORS `*`;
  LOS40 i Cadena Dial comprovades).
- HLS: les públiques (3Cat, RNE…) tenen 1-2 h de finestra; la resta, 12-40 s.
- Podcasts: el 90 % dels episodis deixen llegir l'àudio a tota la cadena de redireccions
  (iVoox no).
- Chrome limita l'àudio d'un MediaSource a uns 12 MB: no n'hi ha prou per a 30 min a
  128 kbps. Per això el directe es desa a part i el MediaSource només en té un tros.
- WebKit (Safari, iPhone) no deixa analitzar el directe ni amb MediaSource (vegeu
  «ANÀLISI A PART» a index.html): allà no toquem la reproducció.

## Enfocaments considerats (rebobinar el directe, que és el que té més risc)
1. **Llegir el stream nosaltres (fetch) i fer-lo sonar amb MediaSource; desar-ne 30 min a
   part** (triat): una sola connexió, sense dades de més; dona també el títol ICY del
   mateix flux i àudio analitzable.
2. Segona connexió en paral·lel que grava mentre l'element sona com sempre: dobla les
   dades i no deixa «reprendre on era» sense canviar igualment de motor.
3. Només el que dona el servidor (finestra HLS): no serveix per al 90 % que són directes.

## Disseny
### Mòduls nous (sense dependències, provats amb `node --test`)
- `escolta.js`: temporitzador (temps restant, volum de la fosa), velocitats, detector de
  silencis (estat i temps estalviat).
- `directe.js`: separador ICY (amb `icy-metaint` o trobant-lo al flux), comptador de
  trames MP3/ADTS (segons exactes), magatzem de 30 min, lectura de títols (ICY, Triton,
  status-json, ID3 d'HLS), filtre de títols brossa i separació artista/títol.

### Temporitzador per dormir
Botó amb una lluna: 15/30/45/60/90 min, o «al final de l'episodi». L'últim minut baixa el
volum a poc a poc i s'atura, sigui on sigui que soni (aquí, altaveus, Chromecast, finestra
a part). Després es torna a deixar el volum com era. El botó mostra els minuts que queden.

### Podcasts: velocitat i silencis
Botó «1×» només amb episodis i so en aquest dispositiu: 0,8 / 1 / 1,25 / 1,5 / 1,75 / 2.
Es recorda. «Saltar silencis» accelera a 3× els trossos sense veu i compta el temps
estalviat; només quan l'episodi es llegeix amb CORS (si no, desactivat i explicat).

### La cançó que sona
Fonts, per ordre: ICY dins del flux (motor del directe), API de Triton (StreamTheWorld),
`status-json.xsl` d'Icecast, ID3 d'HLS. Consulta cada 30 s (60 s amb dades mòbils) i
només mentre sona. Es mostra «♪ Artista – Títol» a la barra i al gadget, i a la pantalla
de bloqueig (Media Session). Portada: cerca d'Apple (CORS), en cau la de l'emissora.
Títols brossa (el nom de l'emissora, anuncis amb adreces web, buits) no es mostren.
Botó ♡ per desar la cançó; panell «Cançons desades» amb enllaços de cerca a Spotify i
YouTube i botó per esborrar. Fins a 200, al dispositiu.

### Pausar i rebobinar el directe
> **Retirat el 6-12-2026 a petició de l'usuari** («quita lo de rebobinar emisoras»). Les
> emissores sonen pel camí de sempre i el motor ja no existeix; amb ell marxen els títols ICY
> (la cançó surt només de Triton, Icecast i l'ID3 de les HLS). Dels controls, queden «−15 s» i
> «+30 s» dels podcasts i l'endarrere i endavant de la pantalla de bloqueig per als episodis.
- Directes (no HLS) llegibles, fora d'Apple, sense AirPlay ni altaveus: motor propi.
  `fetch` (primer amb `Icy-MetaData: 1`; si el preflight falla, sense) → separador ICY →
  trames senceres → magatzem (30 min, màx. 60 MB) → SourceBuffer en mode `sequence`,
  amb ~30 s per davant i ~60 s per darrere del punt d'escolta.
- En pausa continua gravant fins a 30 min (10 amb dades mòbils o estalvi de dades); després
  talla la connexió i, en reprendre, quan s'acaba el que hi ha desat torna a connectar.
- Si el flux es talla, el motor es reconnecta sol (3 cops) sense aturar el so; si no pot,
  passa a la reconnexió de sempre.
- Si el motor no pot (tipus d'àudio no suportat, fetch bloquejat, error abans de sonar),
  l'emissora sona pel camí de sempre: res que ja sonava deixa de sonar.
- HLS: hls.js amb memòria enrere; es pot rebobinar dins la finestra que doni el servidor.
- Controls: la fila de la barra d'avanç també per al directe: «−30 s», barra amb la finestra,
  temps darrere del directe i botó «Directe». Als podcasts, la mateixa fila guanya «−15 s» i
  «+30 s». Pantalla de bloqueig: endarrere i endavant.

### Textos
Tots els textos nous, als deu idiomes de l'app.

## Fora d'abast
- Rebobinar a l'iPhone i a Safari (WebKit), amb AirPlay o en un altaveu.
- Títols de les emissores que no els envien o no els deixen llegir.
- Subtítols traduïts, despertador i globus 3D (descartats per l'usuari).
