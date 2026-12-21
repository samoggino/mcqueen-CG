"use strict";

// --- STATO DELLA SCENA ---
var meshCarrozzeria = null, textureCarrozzeria = null;
var meshOcchi = null, textureOcchi = null;
var meshFondo = null, textureFondo = null;

// Componenti della ruota sdoppiate + Bullone singolo
var meshRuotaGomma = null, textureRuotaGomma = null;
var meshRuotaCerchio = null, textureRuotaCerchio = null;
var meshBullone = null, textureBullone = null;

// Contatore degli asset caricati (6 in totale)
var _assetsLoaded = 0;

var settings = {
    sollevaCric: 0.0,
    ruotaGomme: 0.0,
    ruoteInMoto: false,
    luceX: 1.0,
    luceY: 2.0,
    luceZ: 1.5
};

// --- POSIZIONE DELLE RUOTE ---
// Centri dei passaruota, presi dal modello originale (mcforepxort1.obj).
// La ruota esportata da Blender ha il lato esterno verso -X. Lo specchio la adatta ai due lati:
//  - a sinistra ribalta X, cosi' cerchione e bulloni guardano verso l'esterno;
//  - a destra ribalta Z, cosi' la scritta sullo pneumatico si legge nel verso giusto.
var ruote = [
    { x: 1.434, y: 0.673, z: 2.183, specchio: [-1, 1, 1] },   // 0: anteriore sinistra
    { x: -1.396, y: 0.673, z: 2.183, specchio: [1, 1, -1] },  // 1: anteriore destra
    { x: 1.434, y: 0.673, z: -1.489, specchio: [-1, 1, 1] },  // 2: posteriore sinistra
    { x: -1.396, y: 0.673, z: -1.489, specchio: [1, 1, -1] }  // 3: posteriore destra
];

// Distanze lungo l'asse della ruota, rispetto al centro del cerchione
var OFFSET_GOMMA = 0.081;
var OFFSET_BULLONE = 0.069;
var RAGGIO_BULLONI = 0.118;    // distanza dei bulloni dal centro della ruota
var FASE_BULLONI = 45;         // angolo del primo foro (gradi)
var ESTRAZIONE_MASSIMA = 0.4;  // quanto si sfila un bullone svitato

// --- STRUTTURA DATI INTERATTIVA PER I BULLONI ---
// Gestiamo le 4 ruote in modo indipendente. Ognuna ha 5 bulloni con il proprio stato.
// Indici ruote: 0 = Ant_Sx, 1 = Ant_Dx, 2 = Post_Sx, 3 = Post_Dx (stesso ordine del renderer)
var statoBulloni = [
    // 0. Anteriore Sinistra
    [
        { angolo: 0, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 72, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 144, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 216, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 288, svitato: false, estrazione: 0.0, hover: false }
    ],
    // 1. Anteriore Destra
    [
        { angolo: 0, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 72, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 144, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 216, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 288, svitato: false, estrazione: 0.0, hover: false }
    ],
    // 2. Posteriore Sinistra
    [
        { angolo: 0, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 72, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 144, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 216, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 288, svitato: false, estrazione: 0.0, hover: false }
    ],
    // 3. Posteriore Destra
    [
        { angolo: 0, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 72, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 144, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 216, svitato: false, estrazione: 0.0, hover: false },
        { angolo: 288, svitato: false, estrazione: 0.0, hover: false }
    ]
];

// --- CARICAMENTO ASSET ---
// capovolgi: true se le coordinate V del file OBJ partono dal basso dell'immagine.
// WebGL mette la prima riga del PNG (quella in alto) a V = 0, quindi in quel caso va ribaltata.
function loadTexture(imgUrl, capovolgi, callback) {
    var texture = gl.createTexture();
    var image = new Image();
    image.onload = function () {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, capovolgi);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        callback(texture);
    };
    image.src = imgUrl;
}

function loadObjAndTexture(objUrl, imgUrl, capovolgi, callback) {
    glm.loadOBJ(objUrl, function (mesh) {
        glm.initMeshBuffers(gl, mesh);
        loadTexture(imgUrl, capovolgi, function (texture) {
            callback(mesh, texture);
        });
    });
}

// Sposta in una nuova mesh le facce che usano un certo materiale, per dare loro un'altra texture.
// I vertici restano condivisi. La faccia 0 e' un segnaposto: glm conta le facce da 1.
function separaMateriale(mesh, nomeMateriale) {
    var usaMateriale = function (face, i) {
        return i > 0 && mesh.materials[face.material].name === nomeMateriale;
    };
    var facce = [mesh.face[0]].concat(mesh.face.filter(usaMateriale));
    var nuova = {
        vert: mesh.vert, normal: mesh.normal, textCoords: mesh.textCoords,
        face: facce, nface: facce.length - 1
    };
    mesh.face = mesh.face.filter(function (face, i) { return !usaMateriale(face, i); });
    mesh.nface = mesh.face.length - 1;

    // Ricrea i buffer delle due mesh con le facce aggiornate
    glm.initMeshBuffers(gl, mesh);
    glm.initMeshBuffers(gl, nuova);
    return nuova;
}

function checkIfReady() {
    _assetsLoaded++;
    if (_assetsLoaded >= 6) { // Attende i 5 file OBJ e la texture degli occhi
        document.getElementById("loading").style.display = "none";
        requestAnimationFrame(render);
    }
}

function loadScene() {
    // 1. Scocca
    loadObjAndTexture(
        'blender/source/scocca.obj',
        'blender/textures/Mainbodycoloras1.png',
        true,
        function (mesh, tex) {
            meshCarrozzeria = mesh;
            textureCarrozzeria = tex;
            meshOcchi = separaMateriale(mesh, 'mcq_eye.001');
            checkIfReady();
        }
    );

    // Occhi (sul parabrezza): fanno parte della scocca ma hanno una texture propria
    loadTexture('blender/textures/Maineyespaint.png', true, function (tex) {
        textureOcchi = tex;
        checkIfReady();
    });

    // 2. Fondo (usa la stessa immagine della scocca)
    loadObjAndTexture(
        'blender/source/fondo.obj',
        'blender/textures/Mainbodycoloras1.png',
        true,
        function (mesh, tex) {
            meshFondo = mesh;
            textureFondo = tex;
            checkIfReady();
        }
    );

    // 3. Pneumatico (Gomma)
    loadObjAndTexture(
        'blender/source/pneumatico.obj',
        'blender/textures/Maintyrepaint.png',
        false,
        function (mesh, tex) {
            meshRuotaGomma = mesh;
            textureRuotaGomma = tex;
            checkIfReady();
        }
    );

    // 4. Cerchione (Base metallica senza bulloni)
    loadObjAndTexture(
        'blender/source/cerchione.obj',
        'blender/textures/Maintyrepaint.png',
        false,
        function (mesh, tex) {
            meshRuotaCerchio = mesh;
            textureRuotaCerchio = tex;
            checkIfReady();
        }
    );

    // 5. Bullone Singolo (Condivide la stessa texture del cerchione)
    loadObjAndTexture(
        'blender/source/bullone.obj',
        'blender/textures/Maintyrepaint.png',
        false,
        function (mesh, tex) {
            meshBullone = mesh;
            textureBullone = tex;
            checkIfReady();
        }
    );
}

function setupGUI() {
    var gui = new dat.GUI();
    gui.add(settings, 'sollevaCric', 0, 5).name('Solleva Auto').listen();
    gui.add(settings, 'ruotaGomme', 0, 360).name('Gira Ruote').listen();
    gui.add(settings, 'ruoteInMoto').name('Ruote in moto').listen();
    gui.add({ bulloni: svitaRiavvitaTutti }, 'bulloni').name('Svita / riavvita tutti');
    gui.add({ vista: resetCamera }, 'vista').name('Vista iniziale');

    var folderLuce = gui.addFolder('Posizione Luce');
    folderLuce.add(settings, 'luceX', -5, 5);
    folderLuce.add(settings, 'luceY', -5, 5);
    folderLuce.add(settings, 'luceZ', -5, 5);
    folderLuce.open();

    // Su uno schermo stretto il pannello parte chiuso, per non coprire l'auto
    if (window.innerWidth < 600) gui.close();
}