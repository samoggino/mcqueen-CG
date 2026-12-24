"use strict";

// --- TELECAMERA (stile Blender adattato per Web) ---
var cameraTheta = 0.5;      // angolo orizzontale (radians)
var cameraPhi = 0.8;        // angolo verticale (radians)
var cameraRadius = 15;      // distanza dal target richiesta
var cameraDistanza = 15;    // distanza effettiva: vedi limitaCamera() in collisioni.js
var cameraTarget = [0, 0, 0]; // punto guardato

// Riporta la telecamera alla vista iniziale
function resetCamera() {
    _animazione = null;
    ruotaInquadrata = null;
    mostraPulsanteIndietro(false);
    cameraTheta = 0.5;
    cameraPhi = 0.8;
    cameraRadius = cameraDistanza = 15;
    cameraTarget = [0, 0, 0];
}

// --- VISTA FRONTALE DI UNA RUOTA ---
var ruotaInquadrata = null;   // indice della ruota inquadrata, o null
var _vistaPrecedente = null;  // vista a cui tornare
var _animazione = null;       // spostamento in corso: { da, a, t }, con t da 0 a 1

function leggiVista() {
    return { theta: cameraTheta, phi: cameraPhi, radius: cameraDistanza, target: cameraTarget.slice() };
}

// Porta gradualmente la telecamera a una nuova vista
function animaVerso(vista) {
    var da = leggiVista();
    // Toglie i giri interi, cosi' la telecamera ruota dalla parte piu' corta
    da.theta -= Math.round((da.theta - vista.theta) / (2 * Math.PI)) * 2 * Math.PI;
    _animazione = { da: da, a: vista, t: 0 };
}

// Chiamata a ogni fotogramma
function aggiornaAnimazioneCamera(dt) {
    if (!_animazione) return;
    var an = _animazione;
    an.t = Math.min(1, an.t + dt / 0.8);           // dura 0.8 secondi
    var k = an.t * an.t * (3 - 2 * an.t);          // parte e arriva dolcemente
    var mescola = function (x, y) { return x + (y - x) * k; };

    cameraTheta = mescola(an.da.theta, an.a.theta);
    cameraPhi = mescola(an.da.phi, an.a.phi);
    cameraRadius = mescola(an.da.radius, an.a.radius);
    for (var i = 0; i < 3; i++) cameraTarget[i] = mescola(an.da.target[i], an.a.target[i]);

    if (an.t === 1) _animazione = null;
}

// Se l'utente muove la vista, il comando torna subito a lui
function interrompiAnimazione() {
    _animazione = null;
}

// Mette la telecamera sull'asse della ruota i, rivolta verso il suo centro
function inquadraRuota(i) {
    if (ruotaInquadrata === null) _vistaPrecedente = leggiVista();
    ruotaInquadrata = i;
    settings.ruoteInMoto = false;   // con la ruota ferma si possono svitare i bulloni
    animaVerso(vistaInAsse(i));
    mostraPulsanteIndietro(true);
}

function vistaInAsse(i) {
    // Distanza a cui il cerchione riempie lo schermo: su un telefono in verticale conta la larghezza
    var aspect = gl.canvas.clientWidth / gl.canvas.clientHeight;
    var distanza = Math.max(1.4, 0.55 / (Math.tan(30 * Math.PI / 180) * Math.min(1, aspect)));

    var r = ruote[i];
    return {
        theta: r.x > 0 ? Math.PI / 2 : -Math.PI / 2,   // l'asse della ruota e' parallelo a X
        phi: Math.PI / 2,                              // alla stessa altezza del mozzo
        radius: distanza,
        target: [r.x, r.y + settings.sollevaCric, r.z]
    };
}

// Vista di tre quarti, piu' lontana: mostra la ruota tolta e il passaruota vuoto
function vistaRuotaTolta(i) {
    var aspect = gl.canvas.clientWidth / gl.canvas.clientHeight;
    var r = ruote[i];
    var lato = r.x > 0 ? 1 : -1;
    // Davanti per le ruote anteriori, dietro per le posteriori: l'altra ruota non copre la vista
    var angolo = Math.PI / 2 + (r.z > 0 ? -0.7 : 0.7);
    return {
        theta: lato * angolo,
        phi: 1.2,
        radius: 3.2 / Math.min(1, aspect) + settings.sollevaCric,
        target: [r.x + lato * DISTANZA_SMONTAGGIO / 2, r.y + settings.sollevaCric / 2, r.z]
    };
}

function tornaIndietro() {
    if (ruotaInquadrata === null) return;
    ruotaInquadrata = null;
    animaVerso(_vistaPrecedente);
    mostraPulsanteIndietro(false);
}

function mostraPulsanteIndietro(visibile) {
    document.getElementById('indietro').style.display = visibile ? 'block' : 'none';
}

// Se l'auto viene alzata mentre si guarda una ruota, la telecamera sale con lei
var _ultimoCric = 0;
function seguiCric() {
    var dy = settings.sollevaCric - _ultimoCric;
    _ultimoCric = settings.sollevaCric;
    if (ruotaInquadrata === null || dy === 0) return;
    if (statoRuote[ruotaInquadrata].fuori > 0) dy /= 2;   // resta a meta' tra l'auto e la ruota a terra
    if (_animazione) _animazione.a.target[1] += dy;
    else cameraTarget[1] += dy;
}

// Stato interno per il dragging
var _camState = null;       // 'orbit', 'pan' o null

// Direzione (di modulo 1) dal punto guardato alla telecamera, dalle coordinate sferiche
function direzioneCamera() {
    return [
        Math.sin(cameraTheta) * Math.sin(cameraPhi),
        Math.cos(cameraPhi),
        Math.cos(cameraTheta) * Math.sin(cameraPhi)
    ];
}

// Restituisce la posizione della telecamera nello spazio 3D
function getCameraPosition() {
    var dir = direzioneCamera();
    return [
        cameraTarget[0] + dir[0] * cameraDistanza,
        cameraTarget[1] + dir[1] * cameraDistanza,
        cameraTarget[2] + dir[2] * cameraDistanza
    ];
}

// Moltiplica la distanza della telecamera, tra 1 e 100. Parte dalla distanza effettiva, cosi'
// dopo essersi fermata contro l'auto la telecamera si allontana subito
function zoomCamera(fattore) {
    cameraRadius = Math.max(1, Math.min(100, cameraDistanza * fattore));
    limitaCamera();
}

// Calcola la viewProjectionMatrix (proiezione * vista)
function getViewProjectionMatrix(gl) {
    var fov = 60 * Math.PI / 180;
    var aspect = gl.canvas.clientWidth / gl.canvas.clientHeight;
    // Piano near vicino, cosi' lo zoom ravvicinato non taglia la carrozzeria
    var projectionMatrix = m4.perspective(fov, aspect, 0.1, 200);

    var cameraPosition = getCameraPosition();
    var cameraMatrix = m4.lookAt(cameraPosition, cameraTarget, [0, 1, 0]);
    var viewMatrix = m4.inverse(cameraMatrix);

    return m4.multiply(projectionMatrix, viewMatrix);
}

// Puntatori (mouse o dita) attualmente appoggiati, con la loro ultima posizione
var _puntatori = new Map();
var _gestoMultiplo = false;   // true se il gesto in corso ha usato almeno due dita

// Sposta il punto guardato lungo gli assi dello schermo
function panCamera(deltaX, deltaY) {
    var factor = cameraDistanza * 0.002;
    var forward = direzioneCamera();
    var right = Normalize(Cross(forward, [0, 1, 0]));
    var up = Cross(right, forward);
    cameraTarget[0] += (right[0] * deltaX + up[0] * deltaY) * factor;
    cameraTarget[1] += (right[1] * deltaX + up[1] * deltaY) * factor;
    cameraTarget[2] += (right[2] * deltaX + up[2] * deltaY) * factor;
}

// Punto medio tra le due dita e loro distanza
function misuraDita() {
    var dita = Array.from(_puntatori.values());
    var dx = dita[1].x - dita[0].x, dy = dita[1].y - dita[0].y;
    return {
        x: (dita[0].x + dita[1].x) / 2,
        y: (dita[0].y + dita[1].y) / 2,
        distanza: Math.max(1, Math.sqrt(dx * dx + dy * dy))
    };
}

// Inizializza gli event listener del puntatore sulla canvas.
// Gli eventi pointer valgono sia per il mouse sia per il touch: ogni dito ha il suo pointerId.
//  - mouse o un dito: orbita (con Shift: pan)
//  - due dita: pinch per lo zoom, spostamento parallelo per il pan
function setupCameraInput(canvas) {

    canvas.addEventListener('pointerdown', function (e) {
        // Accetta sia il Click Sinistro (0) che il Click Centrale (1) per supportare il touchpad
        if (e.button !== 0 && e.button !== 1) return;
        e.preventDefault();

        // Continua a ricevere gli eventi anche se il puntatore esce dal canvas durante il drag
        canvas.setPointerCapture(e.pointerId);

        _puntatori.set(e.pointerId, { x: e.clientX, y: e.clientY });
        _gestoMultiplo = _puntatori.size > 1;
        _camState = e.shiftKey ? 'pan' : 'orbit';
    });

    // pointercancel arriva quando il sistema interrompe il tocco (es. una notifica)
    function rilascia(e) {
        _puntatori.delete(e.pointerId);
        if (_puntatori.size === 0) _camState = null;
    }
    canvas.addEventListener('pointerup', rilascia);
    canvas.addEventListener('pointercancel', rilascia);

    canvas.addEventListener('pointermove', function (e) {
        var p = _puntatori.get(e.pointerId);
        if (!p) return; // Se non stiamo trascinando, ignora il movimento
        if (e.clientX !== p.x || e.clientY !== p.y) interrompiAnimazione();

        if (_puntatori.size === 2) {
            var prima = misuraDita();
            p.x = e.clientX;
            p.y = e.clientY;
            var dopo = misuraDita();
            // Dita che si allontanano: la telecamera si avvicina in proporzione
            zoomCamera(prima.distanza / dopo.distanza);
            panCamera(dopo.x - prima.x, dopo.y - prima.y);
            return;
        }

        var deltaX = e.clientX - p.x;
        var deltaY = e.clientY - p.y;
        p.x = e.clientX;
        p.y = e.clientY;
        if (_puntatori.size > 2) return;

        if (_camState === 'orbit') {
            cameraTheta -= deltaX * 0.005;
            cameraPhi = Math.max(0.1, Math.min(Math.PI - 0.1, cameraPhi - deltaY * 0.005));
        } else if (_camState === 'pan') {
            panCamera(deltaX, deltaY);
        }
    });

    // Lo zoom funziona nativamente con lo scorrimento a due dita dei touchpad moderni
    canvas.addEventListener('wheel', function (e) {
        e.preventDefault();
        interrompiAnimazione();
        zoomCamera(1 + e.deltaY * 0.001);
    });

    // Evita l'apertura del menu contestuale se si usano click alternativi
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
}