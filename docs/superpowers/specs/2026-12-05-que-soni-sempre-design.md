# Que tot el que es mostra soni — disseny

## Per què
L'usuari vol que les emissores i els podcasts que surten a la llista sonin sempre:
el que no dona servei no s'ha de mostrar. L'app ho ha de comprovar sola.

## Què hem mesurat (5-12-2026)
- Emissores (Radio Browser, ja amb `hidebroken=true`): ~90 % sonen al navegador.
  Un script des del servidor en donava per mortes el doble: Chrome sí que valida
  certificats que Node rebutja. **La comprovació s'ha de fer al dispositiu.**
- StreamTheWorld (LOS40, Radiolé, Onda Cero…): Radio Browser desa un servidor numerat
  que caduca. El redirector oficial (`playerservices…/livestream-redirect/<punt>`) en
  dona un de viu, amb CORS.
- Podcasts (top 100 d'Espanya): el 17 % tenen el canal sense CORS (iVoox, Acast,
  Feedburner) i no s'obrien. Apple (`lookup?entity=podcastEpisode`) en dona els episodis
  amb CORS. L'últim episodi dels llegibles sonava en el 100 % dels casos.
- Radio Browser té dos servidors (de1, de2); l'app només en feia servir un.

## Enfocaments considerats
1. **Comprovació al dispositiu, en segon pla, amb registre i reintents** (triat): el
   que diu el navegador de l'usuari és el que compta; el registre fa que la segona
   vegada la llista ja surti neta a l'instant.
2. Comprovació des d'un servidor (GitHub Action que publica un JSON): no veu el que veu
   el navegador (certificats, CORS, ICY) i amagaria emissores que sí que sonen.
3. Esperar a provar-les totes abans d'ensenyar la llista: 15-25 s d'espera. No.

## Disseny
- `salut.js` (sense dependències, provat amb `node --test`):
  - `prova(url)`: amb CORS → estat i tipus; si no, sense CORS → el servidor contesta?;
    si contesta però no es pot llegir, mana un `<audio>` mut. Resultat `ok`/`ko`/`dubte`.
  - Registre per emissora `{e, t, n}`: `ok` val 24 h; `ko` es torna a provar a 1 h,
    6 h i 24 h; `ko` amaga com a molt 7 dies. `dubte` (p. ex. iOS sense gest) no amaga.
  - Cua amb concurrència 3. Els `ko` es confirmen: si n'arriben 6 seguits sense cap `ok`,
    es mira si hi ha xarxa; si no n'hi ha, es descarten i la cua s'atura fins a `online`.
  - `redireccioStw(url)` i `episodisApple(json)`.
- `index.html`:
  - La llista no pinta les emissores amagades. Preferides i pròpies no s'amaguen mai
    (són de l'usuari): surten amb OFFLINE, com fins ara.
  - Després de pintar, en segon pla, es proven les que ho necessiten (primer les
    visibles). Una que falla desapareix de la llista. Amb estalvi de dades, no es prova
    res en segon pla.
  - Les emissores només http en una pàgina https no es proven (sonen per la finestra a
    part); es prova la seva variant https.
  - Reproducció: StreamTheWorld primer pel redirector. Si una emissora que ja sonava es
    talla (error, final, 15 s sense avançar), es reconnecta al mateix enllaç fins a 5
    vegades, i sense xarxa espera `online`; no es marca com a caiguda.
  - Radio Browser: de1 i, si falla, de2. La llista desada es refresca si té més d'un dia.
  - Podcasts: canal propi → episodis d'Apple → canals alternatius. Si res no funciona,
    el podcast es marca i s'amaga.

## Fora d'abast (seguiment)
- App d'Android: permetre contingut mixt perquè les emissores només http sonin dins
  l'app sense la finestra a part. Cal una APK nova i provar-ho en un mòbil.
