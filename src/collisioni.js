"use strict";

// --- LA TELECAMERA NON ENTRA NELL'AUTO ---
// L'auto e' racchiusa in un volume semplice: una scatola con il davanti tagliato in diagonale, per
// seguire parabrezza e cofano. La telecamera sta sulla semiretta che parte dal punto guardato:
// come nel clipping di una linea rispetto a un parallelepipedo, si scrive la semiretta in forma
// parametrica, p(t) = p0 + t * dir, e si cercano i valori di t in cui attraversa le facce.
// Se la telecamera cade tra l'ingresso e l'uscita e' dentro il volume, e va spostata su una faccia.

// Spazio lasciato attorno all'auto: deve superare il piano near (0.1), che altrimenti la taglierebbe
var MARGINE_CAMERA = 0.2;

// Ogni faccia e' un piano [nx, ny, nz, d]: un punto p e' dalla parte interna se n . p <= d
var facceAuto = [
    [1, 0, 0, 1.65], [-1, 0, 0, 1.65],     // fianchi
    [0, 1, 0, 2.33], [0, -1, 0, 0.02],     // tetto e parte bassa delle ruote
    [0, 0, 1, 3.55], [0, 0, -1, 3.25],     // muso e alettone
    [0, 0.944, 0.33, 2.37]                 // taglio diagonale da tetto a muso
];

// Scatola attorno a una ruota tolta, che si trova fuori dal volume dell'auto
function facceRuota(i) {
    var c = m4.transformPoint(getMatriceRuota(i), [0, 0, 0]);
    var lato = ruote[i].x > 0 ? 1 : -1;
    var a = c[0] + lato * 0.19, b = c[0] - lato * 0.46;   // faccia esterna e interna
    return [
        [1, 0, 0, Math.max(a, b)], [-1, 0, 0, -Math.min(a, b)],
        [0, 1, 0, c[1] + RAGGIO_RUOTA], [0, -1, 0, RAGGIO_RUOTA - c[1]],
        [0, 0, 1, c[2] + RAGGIO_RUOTA], [0, 0, -1, RAGGIO_RUOTA - c[2]]
    ];
}

// Tratto della semiretta p0 + t * dir interno al volume: { entra, esce }, oppure null
function trattoInterno(facce, p0, dir) {
    var entra = 0, esce = Infinity;
    for (var i = 0; i < facce.length; i++) {
        var n = facce[i];
        var distanza = n[3] + MARGINE_CAMERA - Dot(n, p0);   // positiva se p0 e' dalla parte interna
        var verso = Dot(n, dir);                             // positivo se la semiretta va verso l'esterno
        if (Math.abs(verso) < 1e-9) {
            if (distanza < 0) return null;                   // parallela alla faccia e all'esterno
        } else if (verso > 0) {
            esce = Math.min(esce, distanza / verso);
        } else {
            entra = Math.max(entra, distanza / verso);
        }
    }
    return entra < esce ? { entra: entra, esce: esce } : null;
}

// Aggiorna cameraDistanza, la distanza effettiva della telecamera: e' quella richiesta
// (cameraRadius), a meno che non porti dentro l'auto o dentro una ruota tolta
function limitaCamera() {
    var dir = direzioneCamera();
    // L'auto sale con il cric: equivale ad abbassare il punto guardato
    var p0 = [cameraTarget[0], cameraTarget[1] - settings.sollevaCric, cameraTarget[2]];

    var tratti = [trattoInterno(facceAuto, p0, dir)];
    statoRuote.forEach(function (stato, i) {
        if (stato.fuori > 0) tratti.push(trattoInterno(facceRuota(i), cameraTarget, dir));
    });
    tratti = tratti.filter(function (t) { return t; });
    tratti.sort(function (a, b) { return a.entra - b.entra; });

    // Unisce i tratti che si sovrappongono, poi cerca quello che contiene la telecamera
    var uniti = [];
    tratti.forEach(function (t) {
        var ultimo = uniti[uniti.length - 1];
        if (ultimo && t.entra <= ultimo.esce) ultimo.esce = Math.max(ultimo.esce, t.esce);
        else uniti.push(t);
    });
    var dentro = uniti.find(function (t) { return cameraRadius > t.entra && cameraRadius < t.esce; });

    if (!dentro) {
        cameraDistanza = cameraRadius;
    } else if (dentro.entra === 0) {
        // Il punto guardato e' dentro l'auto: la telecamera scivola sulla superficie
        cameraDistanza = dentro.esce;
    } else {
        // Il punto guardato e' fuori: la telecamera si ferma sulla faccia da cui e' arrivata
        var vicinaIngresso = Math.abs(cameraDistanza - dentro.entra) < Math.abs(cameraDistanza - dentro.esce);
        cameraDistanza = vicinaIngresso ? dentro.entra : dentro.esce;
        cameraRadius = cameraDistanza;
    }
}
