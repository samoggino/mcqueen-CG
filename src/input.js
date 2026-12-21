"use strict";

// --- TASTIERA ---
// Tasti tenuti premuti: aggiornaScena() li legge a ogni fotogramma, cosi' il movimento e' fluido
var _tasti = {};

function setupTastiera() {
    window.addEventListener('keydown', function (e) {
        // Non interferire con le caselle di testo del pannello o con le scorciatoie del browser
        if ((e.target.tagName === 'INPUT' && e.target.type === 'text') || e.ctrlKey || e.metaKey || e.altKey) return;

        var tasto = e.key.toLowerCase();
        _tasti[tasto] = true;

        // Evita lo scorrimento della pagina
        if (tasto === ' ' || tasto.indexOf('arrow') === 0) e.preventDefault();

        // Azioni singole: ignora la ripetizione automatica del tasto
        if (e.repeat) return;
        if (tasto === ' ') settings.ruoteInMoto = !settings.ruoteInMoto;
        if (tasto === 'b') svitaRiavvitaTutti();
        if (tasto === 'r') resetCamera();
    });

    window.addEventListener('keyup', function (e) { _tasti[e.key.toLowerCase()] = false; });

    // Se la finestra perde il fuoco il keyup non arriva: rilascia tutto
    window.addEventListener('blur', function () { _tasti = {}; });
}

// --- AGGIORNAMENTO DELLA SCENA ---
// Chiamata a ogni fotogramma; dt = secondi trascorsi, cosi' la velocita' non dipende dagli fps
function aggiornaScena(dt) {
    // Telecamera
    if (_tasti['arrowleft']) cameraTheta -= 1.5 * dt;
    if (_tasti['arrowright']) cameraTheta += 1.5 * dt;
    if (_tasti['arrowup']) cameraPhi = Math.max(0.1, cameraPhi - 1.5 * dt);
    if (_tasti['arrowdown']) cameraPhi = Math.min(Math.PI - 0.1, cameraPhi + 1.5 * dt);
    if (_tasti['+'] || _tasti['=']) cameraRadius = Math.max(1, cameraRadius * (1 - dt));
    if (_tasti['-']) cameraRadius = Math.min(100, cameraRadius * (1 + dt));

    // Cric
    if (_tasti['w']) settings.sollevaCric = Math.min(5, settings.sollevaCric + 1.5 * dt);
    if (_tasti['s']) settings.sollevaCric = Math.max(0, settings.sollevaCric - 1.5 * dt);

    // Ruote in moto: un giro al secondo
    if (settings.ruoteInMoto) settings.ruotaGomme = (settings.ruotaGomme + 360 * dt) % 360;

    // Bulloni: l'estrazione si avvicina gradualmente al valore finale
    for (var i = 0; i < statoBulloni.length; i++) {
        for (var j = 0; j < statoBulloni[i].length; j++) {
            var b = statoBulloni[i][j];
            if (b.svitato) b.estrazione = Math.min(ESTRAZIONE_MASSIMA, b.estrazione + 0.5 * dt);
            else b.estrazione = Math.max(0, b.estrazione - 0.5 * dt);
        }
    }
}

// --- BULLONI ---
// Se ce n'e' almeno uno avvitato li svita tutti, altrimenti li riavvita tutti
function svitaRiavvitaTutti() {
    var svita = statoBulloni.some(function (ruota) {
        return ruota.some(function (b) { return !b.svitato; });
    });
    statoBulloni.forEach(function (ruota) {
        ruota.forEach(function (b) { b.svitato = svita; });
    });
}

// Trova il bullone sotto il puntatore: costruisce il raggio che parte dalla telecamera e passa
// per il pixel, poi cerca il bullone piu' vicino al raggio entro la distanza "tolleranza"
function trovaBullone(canvas, e, tolleranza) {
    var rect = canvas.getBoundingClientRect();
    // Da pixel a coordinate normalizzate, tra -1 e 1
    var x = (e.clientX - rect.left) / rect.width * 2 - 1;
    var y = 1 - (e.clientY - rect.top) / rect.height * 2;

    var occhio = getCameraPosition();
    // L'inversa della viewProjection riporta un punto dello schermo nella scena
    var lontano = m4.transformPoint(m4.inverse(getViewProjectionMatrix(gl)), [x, y, 1]);
    var dir = Normalize([lontano[0] - occhio[0], lontano[1] - occhio[1], lontano[2] - occhio[2]]);

    var trovato = null;
    for (var i = 0; i < statoBulloni.length; i++) {
        // Le ruote sul lato opposto dell'auto sono nascoste dalla carrozzeria
        var esterno = ruote[i].x > 0 ? 1 : -1;
        if ((occhio[0] - ruote[i].x) * esterno <= 0) continue;

        for (var j = 0; j < statoBulloni[i].length; j++) {
            var centro = m4.transformPoint(getMatriceBullone(i, j), [0, 0, 0]);
            var v = [centro[0] - occhio[0], centro[1] - occhio[1], centro[2] - occhio[2]];
            // Distanza tra punto e retta: modulo del prodotto vettoriale (dir ha modulo 1)
            var c = Cross(v, dir);
            var distanza = Math.sqrt(Dot(c, c));
            if (distanza < tolleranza) {
                tolleranza = distanza;
                trovato = statoBulloni[i][j];
            }
        }
    }
    return trovato;
}

function setupBulloni(canvas) {
    var evidenziato = null, inizioX = 0, inizioY = 0;

    function evidenzia(bullone) {
        if (evidenziato) evidenziato.hover = false;
        evidenziato = bullone;
        if (evidenziato) evidenziato.hover = true;
        canvas.style.cursor = bullone ? 'pointer' : 'default';
    }

    canvas.addEventListener('pointermove', function (e) {
        // Con il dito non esiste il passaggio sopra, e durante il trascinamento si muove la vista
        if (e.pointerType === 'touch' || e.buttons) return;
        evidenzia(trovaBullone(canvas, e, 0.06));
    });
    canvas.addEventListener('pointerleave', function () { evidenzia(null); });

    canvas.addEventListener('pointerdown', function (e) {
        inizioX = e.clientX;
        inizioY = e.clientY;
    });

    // E' un clic solo se il puntatore non si e' spostato: altrimenti era un trascinamento
    canvas.addEventListener('pointerup', function (e) {
        if (e.button !== 0 || e.shiftKey || _gestoMultiplo) return;
        if (Math.abs(e.clientX - inizioX) + Math.abs(e.clientY - inizioY) > 5) return;
        var bullone = trovaBullone(canvas, e, e.pointerType === 'touch' ? 0.1 : 0.06);
        if (bullone) bullone.svitato = !bullone.svitato;
    });
}
