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
        if (tasto === 'escape') tornaIndietro();
    });

    window.addEventListener('keyup', function (e) { _tasti[e.key.toLowerCase()] = false; });

    // Se la finestra perde il fuoco il keyup non arriva: rilascia tutto
    window.addEventListener('blur', function () { _tasti = {}; });
}

// --- AGGIORNAMENTO DELLA SCENA ---
// Chiamata a ogni fotogramma; dt = secondi trascorsi, cosi' la velocita' non dipende dagli fps
function aggiornaScena(dt) {
    // Telecamera
    if (_tasti['arrowleft'] || _tasti['arrowright'] || _tasti['arrowup'] || _tasti['arrowdown'] ||
        _tasti['+'] || _tasti['='] || _tasti['-']) interrompiAnimazione();
    if (_tasti['arrowleft']) cameraTheta -= 1.5 * dt;
    if (_tasti['arrowright']) cameraTheta += 1.5 * dt;
    if (_tasti['arrowup']) cameraPhi = Math.max(0.1, cameraPhi - 1.5 * dt);
    if (_tasti['arrowdown']) cameraPhi = Math.min(Math.PI - 0.1, cameraPhi + 1.5 * dt);
    if (_tasti['+'] || _tasti['=']) zoomCamera(1 - dt);
    if (_tasti['-']) zoomCamera(1 + dt);

    // Cric
    if (_tasti['w']) settings.sollevaCric = Math.min(5, settings.sollevaCric + 1.5 * dt);
    if (_tasti['s']) settings.sollevaCric = Math.max(0, settings.sollevaCric - 1.5 * dt);

    // Dopo il cric, perche' la vista della ruota lo segue
    seguiCric();
    aggiornaAnimazioneCamera(dt);

    // Ruote in moto: un giro al secondo
    if (settings.ruoteInMoto) settings.ruotaGomme = (settings.ruotaGomme + 360 * dt) % 360;

    // Bulloni: l'estrazione si avvicina gradualmente al valore finale
    for (var i = 0; i < statoBulloni.length; i++) {
        for (var j = 0; j < statoBulloni[i].length; j++) {
            var b = statoBulloni[i][j];
            if (b.svitato) b.estrazione = Math.min(ESTRAZIONE_MASSIMA, b.estrazione + 0.5 * dt);
            // Un bullone si riavvita solo quando la ruota e' tornata al suo posto
            else if (statoRuote[i].fuori === 0) b.estrazione = Math.max(0, b.estrazione - 0.5 * dt);
        }
        aggiornaRuota(i, dt);
    }

    // Per ultima, quando auto, ruote e vista sono nella posizione definitiva del fotogramma
    limitaCamera();
}

// --- SMONTAGGIO DELLE RUOTE ---
// Una ruota si puo' togliere solo quando tutti i suoi 5 bulloni sono svitati.
// Il bullone centrale non conta: e' il tappo del mozzo e fa parte del cerchione.
function ruotaLibera(i) {
    return statoBulloni[i].every(function (b) { return b.svitato; });
}

function togliRimettiRuota(i) {
    if (statoRuote[i].tolta || ruotaLibera(i)) statoRuote[i].tolta = !statoRuote[i].tolta;
}

// Fa avanzare il movimento della ruota i: si sfila e poi scende a terra, oppure il contrario
function aggiornaRuota(i, dt) {
    var stato = statoRuote[i];

    if (stato.tolta) {
        if (stato.fuori === 0) {
            // Aspetta che l'ultimo bullone sia uscito del tutto
            if (statoBulloni[i].some(function (b) { return b.estrazione < ESTRAZIONE_MASSIMA; })) return;
            stato.angoloFermo = angoloRuota(i);
            if (ruotaInquadrata === i) animaVerso(vistaRuotaTolta(i));
        }
        if (stato.fuori < 1) {
            stato.fuori = Math.min(1, stato.fuori + dt);
            stato.quota = settings.sollevaCric;
        } else {
            stato.quota = Math.max(0, stato.quota - 3 * dt);
        }
    } else if (stato.fuori > 0) {
        // Prima torna all'altezza del mozzo, poi rientra
        if (stato.fuori === 1 && stato.quota !== settings.sollevaCric) {
            var dy = settings.sollevaCric - stato.quota;
            stato.quota += Math.max(-3 * dt, Math.min(3 * dt, dy));
            return;
        }
        stato.fuori = Math.max(0, stato.fuori - dt);
        if (stato.fuori === 0) {
            stato.sfasamento = stato.angoloFermo - settings.ruotaGomme;   // rimontata senza scatti
            if (ruotaInquadrata === i) animaVerso(vistaInAsse(i));
        }
    }
}

// --- BULLONI ---
// Se ce n'e' almeno uno avvitato li svita tutti, altrimenti li riavvita tutti
// (rimettendo prima al loro posto le ruote tolte)
function svitaRiavvitaTutti() {
    var svita = statoBulloni.some(function (ruota) {
        return ruota.some(function (b) { return !b.svitato; });
    });
    statoBulloni.forEach(function (ruota) {
        ruota.forEach(function (b) { b.svitato = svita; });
    });
    if (!svita) statoRuote.forEach(function (stato) { stato.tolta = false; });
}

// Trova cosa c'e' sotto il puntatore: costruisce il raggio che parte dalla telecamera e passa per
// il pixel, poi cerca il bullone piu' vicino al raggio entro la distanza "tolleranza".
// Restituisce null oppure { ruota, tipo, bullone }, con tipo:
//  - 'bullone': uno dei 5 bulloni
//  - 'centro': il bullone centrale, che inquadra la ruota
//  - 'ruota': una ruota tolta, oppure una montata ma senza piu' bulloni avvitati
function trovaOggetto(canvas, e, tolleranza) {
    var rect = canvas.getBoundingClientRect();
    // Da pixel a coordinate normalizzate, tra -1 e 1
    var x = (e.clientX - rect.left) / rect.width * 2 - 1;
    var y = 1 - (e.clientY - rect.top) / rect.height * 2;

    var occhio = getCameraPosition();
    // L'inversa della viewProjection riporta un punto dello schermo nella scena
    var lontano = m4.transformPoint(m4.inverse(getViewProjectionMatrix(gl)), [x, y, 1]);
    var dir = Normalize([lontano[0] - occhio[0], lontano[1] - occhio[1], lontano[2] - occhio[2]]);

    // Distanza tra un punto e il raggio: modulo del prodotto vettoriale (dir ha modulo 1)
    function distanzaDalRaggio(p) {
        var c = Cross([p[0] - occhio[0], p[1] - occhio[1], p[2] - occhio[2]], dir);
        return Math.sqrt(Dot(c, c));
    }

    // Ruota colpita dal raggio: si interseca il piano della faccia esterna (x costante) e si
    // controlla che il punto cada dentro il cerchio dello pneumatico. Vale la piu' vicina.
    var colpita = null, tMinimo = Infinity;
    for (var r = 0; r < ruote.length; r++) {
        var lato = ruote[r].x > 0 ? 1 : -1;
        if ((occhio[0] - ruote[r].x) * lato <= 0) continue;
        var c = m4.transformPoint(getMatriceRuota(r), [0, 0, 0]);
        var t = (c[0] + lato * 0.15 - occhio[0]) / dir[0];
        var dy = occhio[1] + t * dir[1] - c[1], dz = occhio[2] + t * dir[2] - c[2];
        if (t > 0 && t < tMinimo && dy * dy + dz * dz < RAGGIO_RUOTA * RAGGIO_RUOTA) {
            tMinimo = t;
            colpita = r;
        }
    }
    var ruota = colpita === null ? null : { ruota: colpita, tipo: 'ruota', bullone: null };
    // Una ruota tolta si puo' solo rimettere: i suoi bulloni aspettano
    if (ruota && (statoRuote[colpita].tolta || statoRuote[colpita].fuori > 0)) return ruota;

    var trovato = null;
    for (var i = 0; i < statoBulloni.length; i++) {
        // Le ruote sul lato opposto dell'auto sono nascoste dalla carrozzeria
        var esterno = ruote[i].x > 0 ? 1 : -1;
        if ((occhio[0] - ruote[i].x) * esterno <= 0) continue;
        if (statoRuote[i].tolta || statoRuote[i].fuori > 0) continue;

        // Bullone centrale
        var centro = m4.transformPoint(getMatriceRuota(i), [0, 0, 0]);
        var d = distanzaDalRaggio(centro);

        // Da lontano i bulloni sono troppo piccoli per un dito: un tocco li' vicino inquadra la ruota
        if (e.pointerType === 'touch') {
            var v = [centro[0] - occhio[0], centro[1] - occhio[1], centro[2] - occhio[2]];
            var pixel = RAGGIO_BULLONI * rect.height / (2 * Math.sqrt(Dot(v, v)) * Math.tan(30 * Math.PI / 180));
            if (pixel < 22) {
                if (d < 0.45) return { ruota: i, tipo: 'centro', bullone: null };
                continue;
            }
        }

        if (d < tolleranza) {
            tolleranza = d;
            trovato = { ruota: i, tipo: 'centro', bullone: null };
        }
        for (var j = 0; j < statoBulloni[i].length; j++) {
            d = distanzaDalRaggio(m4.transformPoint(getMatriceBullone(i, j), [0, 0, 0]));
            if (d < tolleranza) {
                tolleranza = d;
                trovato = { ruota: i, tipo: 'bullone', bullone: statoBulloni[i][j] };
            }
        }
    }
    // Senza bulloni tutta la ruota e' cliccabile, anche al centro se e' gia' inquadrata
    if (ruota && ruotaLibera(colpita)) {
        if (!trovato || (trovato.tipo === 'centro' && ruotaInquadrata === colpita)) return ruota;
    }
    return trovato;
}

function setupBulloni(canvas) {
    var evidenziato = null, inizioX = 0, inizioY = 0;

    function evidenzia(trovato) {
        if (evidenziato) evidenziato.hover = false;
        evidenziato = trovato && trovato.bullone;
        if (evidenziato) evidenziato.hover = true;
        canvas.style.cursor = trovato ? 'pointer' : 'default';
    }

    document.getElementById('indietro').addEventListener('click', tornaIndietro);

    canvas.addEventListener('pointermove', function (e) {
        // Con il dito non esiste il passaggio sopra, e durante il trascinamento si muove la vista
        if (e.pointerType === 'touch' || e.buttons) return;
        evidenzia(trovaOggetto(canvas, e, 0.06));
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
        var trovato = trovaOggetto(canvas, e, e.pointerType === 'touch' ? 0.1 : 0.06);
        if (!trovato) return;
        if (trovato.tipo === 'ruota') togliRimettiRuota(trovato.ruota);
        else if (trovato.tipo === 'bullone') trovato.bullone.svitato = !trovato.bullone.svitato;
        else if (trovato.ruota === ruotaInquadrata) tornaIndietro();
        else inquadraRuota(trovato.ruota);
    });
}
