/** Quan plega el motor de Windows: cap pàgina oberta i res a mig baixar, pujar o mudar durant una estona. */
const EN_MARXA = new Set(['queued', 'connecting', 'downloading', 'uploading', 'tria', 'va']); // les dues últimes, mudant la Biblioteca

/**
 * `pagines()`: quantes n'hi ha de connectades; `feina()`: les baixades, les pujades i la mudança. Es compten vegades i no rellotge: si
 * l'ordinador s'adorm, en despertar-se la pàgina encara té temps de tornar a connectar-s'hi.
 */
export function vigilaUs({ pagines, feina, plega, cada = 10_000, cops = 12 }) {
    let sols = 0;
    const t = setInterval(() => {
        sols = pagines() || feina().some(x => EN_MARXA.has(x.state)) ? 0 : sols + 1;
        if (sols >= cops) { clearInterval(t); plega(); }
    }, cada);
    return () => clearInterval(t);
}
