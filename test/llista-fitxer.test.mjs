// Les llistes que venen d'un fitxer: CSV, M3U i text.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { llegeix, text } = createRequire(import.meta.url)('../llista-fitxer.js');
const f = n => readFileSync(new URL('../' + n, import.meta.url), 'utf8');
const curt = r => r.tracks.map(x => [x.artist, x.title, x.duration]);

test('el CSV de «Cançons que t\'agraden»: comes, cometes i accents dins dels camps', () => {
    const r = llegeix('#,Track Name,Artist Name(s),Album Name,Duration,Track URI,Track URL\r\n'
        + '1,To the World - Trance Voyage Mix,O.R.G.A.N.,To the World,6:17,spotify:track:3IBGOAusFsMuce2CTc1365,https://open.spotify.com/track/3IBGOAusFsMuce2CTc1365\r\n'
        + '2,"Get Down On It, ""Live""","Kool, Gang",X,1:25:29,spotify:track:a,b\r\n3,Solamente tú,Pablo Alborán,"Dues\nlínies",4:07,c,d\r\n', 'Spotify - Canciones que me gustan.csv');
    assert.equal(r.name, 'Spotify - Canciones que me gustan');
    assert.deepEqual(curt(r), [['O.R.G.A.N.', 'To the World - Trance Voyage Mix', 377], ['Kool, Gang', 'Get Down On It, "Live"', 5129], ['Pablo Alborán', 'Solamente tú', 247]]);
    assert.deepEqual(r.tracks[1], { title: 'Get Down On It, "Live"', artist: 'Kool, Gang', duration: 5129, durationMs: 5129000, query: 'Kool Get Down On It, "Live"' });
});

test('les columnes es troben pel nom, vinguin de l\'app que vinguin', () => {
    const una = (cap, fila) => curt(llegeix(cap + '\n' + fila, 'x.csv'))[0];
    assert.deepEqual(una('"Track URI","Track Name","Artist URI(s)","Artist Name(s)","Album Name","Album Artist Name(s)","Disc Number","Track Number","Track Duration (ms)","Track Preview URL"', '"spotify:track:1","Mar Endins","spotify:artist:2","Banda Blava","Sal","Uns altres","1","4","200500","https://x"'), ['Banda Blava', 'Mar Endins', 201], 'Exportify');
    assert.deepEqual(una('Track name;Artist name;Album;Playlist name;Type;ISRC', 'Mar Endins;Banda Blava;Sal;La meva;Playlist;ES123'), ['Banda Blava', 'Mar Endins', 0], 'TuneMyMusic, amb punts i coma');
    assert.deepEqual(una('Nombre de la canción,Nombre(s) del artista,Nombre del álbum,Duración de la canción (ms)', 'Mar Endins,Banda Blava,Sal,200000'), ['Banda Blava', 'Mar Endins', 200], 'en castellà');
    assert.deepEqual(una('Name\tArtist\tComposer\tAlbum\tGenre\tSize\tTime\tDisc Number', 'Mar Endins\tBanda Blava\t\tSal\tPop\t1234567\t200\t1'), ['Banda Blava', 'Mar Endins', 200], 'Apple Music, amb tabuladors');
    assert.deepEqual(una('Artista,Títol', 'Banda Blava,Mar Endins'), ['Banda Blava', 'Mar Endins', 0]);
});

test('M3U i text: un tema per línia', () => {
    const m = llegeix('#EXTM3U\n#PLAYLIST:Estiu al Port\n#EXTINF:200,Banda Blava - Mar Endins\nMusica/a.mp3\n#EXTINF:-1 group="x",Nit Clara\nhttp://x/b.mp3\nMusica\\Trance\\03. Gel - Boira.flac\n', 'z.m3u8');
    assert.equal(m.name, 'Estiu al Port');
    assert.deepEqual(curt(m), [['Banda Blava', 'Mar Endins', 200], ['', 'Nit Clara', 0], ['Gel', 'Boira', 0]]);
    const t = llegeix('1. Banda Blava - Mar Endins\n2) Gel – Boira - Radio Edit\n\n99 Luftballons\n', 'La meva.txt');
    assert.equal(t.name, 'La meva');
    assert.deepEqual(curt(t), [['Banda Blava', 'Mar Endins', 0], ['Gel', 'Boira - Radio Edit', 0], ['', '99 Luftballons', 0]]);
});

test('si només hi ha enllaços, ho diu; i si és el d\'una llista, el dona', () => {
    const c = 'https://open.spotify.com/track/3IBGOAusFsMuce2CTc1365\nspotify:track:0cpTGII2PF7IjiWGy4TCWW\n';
    assert.deepEqual(llegeix(c, 'a.txt'), { error: 'fitxerEnllacos' });
    const p = 'https://open.spotify.com/playlist/37i9dQZF1DX0000000000x?si=1';
    assert.deepEqual(llegeix(p + '\n', 'a.txt'), { enllac: p });
    for (const res of ['', '\n\n', 'Track Name,Artist Name(s)\n', 'PK\u0003\u0004\u0000\u0000xl/']) assert.deepEqual(llegeix(res, 'a.csv'), { error: 'fitxerNo' });
});

test('els fitxers vells de Windows i els d\'Apple Music també es llegeixen bé', () => {
    const b = a => Uint8Array.from(a).buffer;
    assert.equal(text(new TextEncoder().encode('\ufeffTítol').buffer), 'Títol');
    assert.equal(text(b([0x54, 0xed, 0x74, 0x6f, 0x6c])), 'Títol', 'Windows-1252');
    assert.equal(text(b([0xff, 0xfe, 0x54, 0, 0xed, 0])), 'Tí', 'UTF-16');
});

test('la pàgina el carrega abans de Spotyseek, i també sense connexió', () => {
    assert.ok(f('sw.js').includes("'./llista-fitxer.js'") && f('index.html').indexOf('src="llista-fitxer.js"') > 0 && f('index.html').indexOf('src="llista-fitxer.js"') < f('index.html').indexOf('src="tracks.js"'));
});
