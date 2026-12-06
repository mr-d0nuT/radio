# Visuals clàssics a l'equalitzador — disseny (curt)

## Per què
L'usuari vol més equalitzadors i recuperar els visuals més mítics dels reproductors d'escriptori
d'abans (Winamp). Es fan com a homenatge: noms propis, sense el nom ni el logotip de Winamp.

## Què hi ha avui
- 9 estils (`VIZ_STYLES`) a la franja de 74 px de sobre el reproductor (`viz-main`) i a la
  finestra flotant (`viz-gadget`, 44 px). Es canvien tocant-la; un avís diu «n / 9».
- Amb el mòbil de costat i so, la franja ocupa tota la pantalla.
- Dades: l'espectre (`freqData`) de l'analitzador (si l'emissora deixa llegir el so), de
  l'anàlisi a part, o pintat (`omplePintat`) quan no n'hi ha. `timeData` (la forma d'ona) ja es
  reserva però no es fa servir.

## On es veuen (triat per l'usuari)
A la franja, com els altres, i amb el mòbil de costat a tota la pantalla, com ara. Res de nou
per a la pantalla completa.

## Enfocaments
- **Dins `drawViz`, com els nou d'ara:** coherent, però `drawViz` ja fa uns 450 línies.
- **Un mòdul `visuals.js` (UMD, com `escolta.js`)** — **triat (decisió meva).** Les peces pures
  (colors, caiguda dels pics, ona feta a partir de l'espectre) es proven amb Node; el dibuix de
  cada estil hi viu en una funció. `drawViz` només hi delega.

## Els cinc estils nous (s'afegeixen al final del cicle: 14 en total)
1. **clàssic** — barres primes; el color depèn de l'alçada (verd a baix, groc, vermell a dalt);
   pics clars que s'aguanten un moment i cauen amb gravetat.
2. **foc** — les mateixes barres, però el degradat va lligat al cim de cada barra (el cim sempre
   és el més calent).
3. **oscil·loscopi** — la forma d'ona com una línia groga i verda.
4. **remolí** — la forma d'ona dibuixada sobre el fotograma anterior, ampliat una mica, girat
   i esvaït (retroalimentació, com els visuals psicodèlics d'aleshores); el zoom i el gir
   segueixen els greus i el color va rodant. La memòria del remolí va a mitja resolució: més
   lleuger al mòbil i el desenfocament hi escau.
5. **constel·lació** — una hèlix 3D de punts que gira; el radi de cada tram segueix la seva
   banda i la profunditat en marca la mida i la brillantor.

## La forma d'ona
- Amb analitzador real (o el de l'anàlisi a part): `getByteTimeDomainData`.
- Si no: una ona feta a partir de l'espectre (suma de sinusoides amb l'amplitud de cada banda
  i fases que avancen). Sense so, una línia plana.

## Fora d'abast
Pantalla completa nova, noms dels estils a l'avís (es queda «n / 14»), presets descarregables.

## Queda per al constructor
Mides exactes (amplada de barra, nombre de punts), velocitats i colors fins, sempre que
funcionin a 44 px (finestra flotant), 74 px (franja) i a tota la pantalla de costat.
