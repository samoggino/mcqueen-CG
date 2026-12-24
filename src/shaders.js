"use strict";

// --- SHADER GLSL ---
// Il codice degli shader e' una stringa: app.js la compila e WebGL la esegue sulla scheda grafica

// Eseguito per ogni vertice: posizione sullo schermo, coordinate texture e normale
var vertexShaderSource = `
attribute vec4 a_position;
attribute vec3 a_normal;
attribute vec2 a_texcoord;

uniform mat4 u_matrix;       // Matrice combinata (Proiezione * Vista * Modello)
uniform mat4 u_worldMatrix;  // Solo Modello (per calcolare le luci)

varying vec2 v_texcoord;
varying vec3 v_normal;

void main() {
    // Calcola la posizione sullo schermo
    gl_Position = u_matrix * a_position;

    // Passa le texture coordinate al fragment shader
    v_texcoord = a_texcoord;

    // Passa la normale orientata correttamente (semplificazione per scalature uniformi)
    v_normal = mat3(u_worldMatrix) * a_normal; 
}
`;

// Eseguito per ogni pixel: colore della texture (o del materiale) per l'illuminazione
var fragmentShaderSource = `
precision mediump float;

varying vec2 v_texcoord;
varying vec3 v_normal;

uniform sampler2D u_texture;
uniform vec3 u_color;          // Colore Kd del materiale (bianco se c'e' la texture)
uniform vec3 u_lightDirection; // Direzione della luce (es. il sole)

void main() {
    // Normalizza i vettori interpolati
    vec3 normal = normalize(v_normal);
    vec3 lightDir = normalize(u_lightDirection);

    // Calcolo illuminazione diffusa (Lambert) + Luce ambientale minima (0.3)
    float light = max(dot(normal, lightDir), 0.0) + 0.3;

    // Leggi il colore dal file .png
    vec4 texColor = texture2D(u_texture, v_texcoord);

    // Moltiplica il colore per la luce calcolata
    // Superfici opache: l'alfa del PNG va ignorato, altrimenti si vedrebbe lo sfondo della pagina
    gl_FragColor = vec4(texColor.rgb * u_color * light, 1.0);
}
`;
