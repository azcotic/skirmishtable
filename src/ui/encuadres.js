/* global THREE */
/**
 * Pantalla #/encuadres: elegir a mano el encuadre del retrato 2D de cada miniatura de un comando.
 * Se hace una vez por miniatura: giras, acercas y mueves el modelo hasta que lo que queda dentro del
 * círculo es lo que quieres ver en la ficha, y lo guardas. Se guardan solo coordenadas (la
 * posición de la cámara y el punto al que mira, relativos a la figura; ver src/view3d/retratos.js)
 * en src/data/retrato-encuadres.js (lo escribe el servidor de desarrollo), listo para commit. Solo existe
 * en desarrollo: en el sitio publicado esta pantalla no se abre.
 */
import { T } from '../i18n/es.js';
import { TTS_TEAMS } from '../data/tts-teams.js';
import { comandoPorId, puedeAnadir } from '../data/teams/index.js';
import { plantillaDe } from '../view3d/units.js';
import { FOV, encuadresComoTexto, borrarEncuadre, claveFigura, cargarEncuadresDelArchivo, encuadreAuto, encuadreDeCamara, encuadreGuardado, frenteAuto, guardarEncuadre, ponerCamara,
  prepararEscena, texturasListas } from '../view3d/retratos.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

let raiz = null, renderer = null, cam = null, controles = null, escena = null, abierto = false;
let equipo = null, nombre = null, ficha = 0;       // ficha: contador para descartar cargas viejas
let renderer2 = null, camBase = null;               // la vista pequeña desde arriba, con la flecha del frente
let frente = 0, flecha = null;                    // el frente de la miniatura (grados, 0 = +z) y su flecha sobre la peana

const equipos = () => TTS_TEAMS.filter(t => comandoPorId(t.id) && t.models && t.models.length);
// Cuántas unidades de un agente caben en un comando (p. ej. 2 Kroxigor, 1 Guardia Saurio): no tiene sentido
// encuadrar más figuras de las que se pueden llevar. Sin ficha de agente conocida, una.
function unidadesMax(id, nombreModelo) {
  const c = comandoPorId(id), base = nombreModelo.replace(/\s*\(.*\)$/, '');
  const k = c && Object.keys(c.agentes).find(x => c.agentes[x].nombre === base);
  if (!k) return 1;
  const l = [];
  while (l.length < 30 && puedeAnadir(c, l, k).ok) l.push(k);
  return Math.max(1, l.length);
}
// Las figuras que se encuadran: por cada nombre, tantas como unidades caben (y figuras haya). Cada una tiene
// su propio encuadre: [{ clave, nombre, n (su número, desde 1), de (cuántas hay), modelo }]
const figuras = id => {
  const t = TTS_TEAMS.find(x => x.id === id), out = [];
  if (!t) return out;
  for (const nombre of new Set(t.models.map(m => m.name))) {
    const mismas = t.models.filter(m => m.name === nombre), cuantas = Math.min(mismas.length, unidadesMax(id, nombre));
    mismas.slice(0, cuantas).forEach((modelo, i) => out.push({ clave: claveFigura(t, modelo), nombre, n: i + 1, de: cuantas, modelo }));
  }
  return out;
};
const nombres = id => figuras(id).map(f => f.clave);
const $ = id => raiz.querySelector("#" + id);
const estado = txt => { const e = $("encestado"); if (e) e.textContent = txt || ""; };

export function abrirEncuadres() {
  if (abierto) return;
  abierto = true;
  const E = T.encuadres, lista = equipos();
  equipo = lista.length ? lista[0].id : null;
  raiz = document.createElement("div");
  raiz.id = "encuadres"; raiz.setAttribute("role", "dialog"); raiz.setAttribute("aria-label", E.titulo);
  raiz.innerHTML = `
    <div class="enc-barra"><h2>${E.titulo}</h2><button class="mini" id="enccerrar">${E.cerrar}</button></div>
    <p class="enc-ayuda">${E.ayuda}</p>
    <div class="enc-cuerpo">
      <div class="enc-lista">
        <select id="encequipo" aria-label="${E.equipo}">${lista.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join("")}</select>
        <div id="enclista" class="enc-agentes"></div>
      </div>
      <div class="enc-visor">
        <div class="enc-fila">
          <div class="enc-col">
            <div class="enc-lienzo"><canvas id="enccanvas"></canvas><div class="enc-guia" aria-hidden="true"></div>
              <canvas id="encbase" class="enc-base" width="240" height="240" title="${E.vistaArriba}" aria-label="${E.vistaArriba}"></canvas></div>
            <div class="enc-ejex" id="encejex" title="${E.ejeXTitulo}">
              <button class="mini" id="encizq" aria-label="${E.izquierda}" title="${E.izquierda}">◀</button>
              <input type="range" id="enceje_x" min="-1" max="1" step="0.005" value="0" aria-label="${E.ejeXTitulo}">
              <button class="mini" id="encder" aria-label="${E.derecha}" title="${E.derecha}">▶</button>
            </div>
          </div>
          <div class="enc-eje" title="${E.ejeTitulo}">
            <button class="mini" id="encarriba" aria-label="${E.subir}" title="${E.subir}">▲</button>
            <input type="range" id="enceje" min="-0.3" max="1.5" step="0.005" value="0.66" aria-label="${E.ejeTitulo}">
            <button class="mini" id="encabajo" aria-label="${E.bajar}" title="${E.bajar}">▼</button>
          </div>
        </div>
        <div class="enc-acciones">
          <button class="mini enc-guardar" id="encguardar">${E.guardar}</button>
          <button class="mini" id="encauto">${E.auto}</button>
          <button class="mini" id="encborrar">${E.borrar}</button>
          <button class="mini" id="encsig">${E.siguiente}</button>
          <button class="mini" id="enccopiar">${E.copiar}</button>
          <span class="enc-ficha" aria-label="${E.vistaFicha}"><canvas id="encmini" width="64" height="64"></canvas></span>
        </div>
        <div class="enc-frente">
          <b>${E.frente}</b>
          <input type="range" id="encfrente" min="0" max="359" step="1" aria-label="${E.frente}">
          <output id="encfrenteval"></output>
          <button class="mini" id="encfm" title="${E.frenteMenos}">↺ 15°</button>
          <button class="mini" id="encfp" title="${E.frenteMas}">↻ 15°</button>
          <button class="mini" id="encf180">180°</button>
          <button class="mini" id="encfauto" title="${E.frenteAutoTitulo}">${E.frenteAuto}</button>
        </div>
        <p class="enc-ayuda enc-frenteayuda">${E.frenteAyuda}</p>
        <p class="enc-estado" id="encestado" aria-live="polite"></p>
      </div>
    </div>
`;
  document.body.appendChild(raiz);
  $("enccerrar").onclick = cerrarEncuadres;
  $("encequipo").onchange = e => { equipo = e.target.value; pintarLista(); seleccionar(nombres(equipo)[0]); };
  $("encguardar").onclick = guardar;
  $("enccopiar").onclick = async () => { try { await navigator.clipboard.writeText(encuadresComoTexto()); estado(E.copiado); } catch (e) { estado(E.sinPortapapeles); } };
  $("encauto").onclick = () => { if (escena) { aplicar(encuadreAuto(escena, frente)); estado(E.autoPuesto); } };
  $("enceje").oninput = e => moverEje(+e.target.value);
  $("enceje_x").oninput = e => moverEjeX(+e.target.value);
  $("encizq").onclick = () => moverEjeX(valorEjeX() - 0.02);
  $("encder").onclick = () => moverEjeX(valorEjeX() + 0.02);
  $("encarriba").onclick = () => moverEje(valorEje() + 0.02);
  $("encabajo").onclick = () => moverEje(valorEje() - 0.02);
  $("encfrente").oninput = e => ponerFrente(+e.target.value);
  $("encfm").onclick = () => ponerFrente(frente - 15);
  $("encfp").onclick = () => ponerFrente(frente + 15);
  $("encf180").onclick = () => ponerFrente(frente + 180);
  $("encfauto").onclick = () => { if (escena) ponerFrente(frenteAuto(escena)); };
  $("encborrar").onclick = async () => { if (!nombre) return; const ok = await borrarEncuadre(equipo, nombre); pintarLista(); estado(ok ? E.borrado : E.falloArchivo); };
  $("encsig").onclick = () => { const n = nombres(equipo), i = n.indexOf(nombre); seleccionar(n[(i + 1) % n.length]); };
  window.addEventListener("resize", ajustar);
  // lo guardado de verdad (el archivo), no la copia con que se cargó la página
  cargarEncuadresDelArchivo().then(ok => {
    if (!abierto) return;
    pintarLista();
    if (!ok) { estado(T.encuadres.sinArchivo); return; }   // sin el archivo no se puede guardar: no tiene sentido empezar
    if (equipo) seleccionar(nombres(equipo)[0]);
  });
}

export function cerrarEncuadres() {
  if (!abierto) return;
  abierto = false; ficha++;
  window.removeEventListener("resize", ajustar);
  try { if (controles) controles.dispose(); } catch (e) {}
  try { if (renderer) { renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); } } catch (e) {}
  try { if (renderer2) { renderer2.dispose(); if (renderer2.forceContextLoss) renderer2.forceContextLoss(); } } catch (e) {}
  renderer = renderer2 = cam = camBase = controles = escena = null;
  if (raiz) raiz.remove();
  raiz = null;
  if (/^#\/?encuadres/.test(location.hash)) history.replaceState(null, "", location.pathname + location.search);
}

function pintarLista() {
  const E = T.encuadres;
  $("enclista").innerHTML = figuras(equipo).map(f => {
    const ok = !!encuadreGuardado(equipo, f.clave), etiqueta = f.de > 1 ? `${f.nombre} · ${f.n}` : f.nombre;
    return `<button class="enc-ag${f.clave === nombre ? " ahora" : ""}${ok ? " hecho" : ""}" data-n="${esc(f.clave)}">${ok ? "✓ " : ""}${esc(etiqueta)}</button>`;
  }).join("") || `<p>${E.sinModelos}</p>`;
  for (const b of $("enclista").querySelectorAll("button")) b.onclick = () => seleccionar(b.dataset.n);
}

// el lienzo cuadrado ocupa lo que cabe; el círculo guía es lo que saldrá en la ficha
function ajustar() {
  if (!renderer) return;
  const cont = $("enccanvas").parentElement, lado = Math.max(200, Math.min(cont.clientWidth, Math.round(window.innerHeight * 0.58), 560));
  cont.style.width = cont.style.height = lado + "px";
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(lado, lado, false);
  $("enceje").style.height = Math.max(120, lado - 100) + "px";   // el control vertical, del alto del visor menos sus dos botones
  $("encejex").style.width = lado + "px";                        // el horizontal, del ancho del visor
}

async function seleccionar(n) {
  const E = T.encuadres, mia = ++ficha;
  nombre = n; pintarLista();
  escena = null;
  const fig = figuras(equipo).find(f => f.clave === n), modelo = fig && fig.modelo;
  if (!modelo) return;
  estado(E.cargando);
  let plantilla;
  for (let i = 0; i < 300; i++) {                    // la plantilla llega cuando se descargó el modelo
    plantilla = plantillaDe(modelo);
    if (plantilla !== undefined || mia !== ficha) break;
    await new Promise(r => setTimeout(r, 400));
  }
  if (mia !== ficha) return;
  if (!plantilla) { estado(E.fallo); return; }
  for (let i = 0; i < 100 && !texturasListas(plantilla) && mia === ficha; i++) await new Promise(r => setTimeout(r, 400));
  if (mia !== ficha) return;
  if (!window.THREE || !THREE.OrbitControls) { estado(E.sin3d); return; }
  const nueva = prepararEscena(plantilla);
  if (!nueva) { estado(E.fallo); return; }
  escena = nueva;
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ canvas: $("enccanvas"), alpha: true, antialias: true });
    renderer.outputEncoding = THREE.sRGBEncoding; renderer.setClearColor(0x000000, 0);
    cam = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
    controles = new THREE.OrbitControls(cam, $("enccanvas"));
    controles.enableDamping = false; controles.screenSpacePanning = true;
    controles.addEventListener("change", sincronizarEje);   // girar o mover con el ratón también mueve el control
    renderer2 = new THREE.WebGLRenderer({ canvas: $("encbase"), alpha: true, antialias: true });
    renderer2.outputEncoding = THREE.sRGBEncoding; renderer2.setClearColor(0x14110e, 0.85);
    renderer2.setSize(150, 150, false);
    camBase = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    ajustar();
    requestAnimationFrame(bucle);
  }
  const guardado = encuadreGuardado(equipo, n);
  frente = guardado && Number.isFinite(guardado.g) ? guardado.g : frenteAuto(escena);
  ponerFlecha();
  // vista desde arriba (la derecha es +x): la figura entera y la flecha, sin depender del encuadre del retrato
  camBase.up.set(0, 0, -1);
  camBase.position.set(escena.origen.x, escena.origen.y + escena.alto * 2.4, escena.origen.z);
  camBase.near = escena.alto / 50; camBase.far = escena.alto * 20; camBase.updateProjectionMatrix();
  camBase.lookAt(escena.origen.x, escena.origen.y, escena.origen.z);
  aplicar(guardado || encuadreAuto(escena, frente));
  mostrarFrente();
  estado(guardado ? E.yaGuardado : E.sinGuardar);
}

// La flecha del frente: plana sobre la peana, apuntando hacia donde la miniatura mira (0 = +z)
function ponerFlecha() {
  const L = escena.alto * 0.42, a = L * 0.09, b = L * 0.22, k = L * 0.62;   // largo, medio ancho del asta y de la punta, dónde empieza la punta
  const v = [-a, 0, 0, a, 0, 0, a, 0, k, -a, 0, 0, a, 0, k, -a, 0, k, -b, 0, k, b, 0, k, 0, 0, L];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(v), 3));
  const m = new THREE.MeshBasicMaterial({ color: 0xe8722e, side: THREE.DoubleSide, transparent: true, opacity: 0.92, depthTest: false });
  flecha = new THREE.Mesh(g, m);
  flecha.renderOrder = 10;
  flecha.position.copy(escena.origen); flecha.position.y += escena.alto * 0.004;
  flecha.rotation.y = frente * Math.PI / 180;
  escena.escena.add(flecha);
}
function mostrarFrente() {
  $("encfrente").value = String(((Math.round(frente) % 360) + 360) % 360);
  $("encfrenteval").textContent = `${((Math.round(frente) % 360) + 360) % 360}°`;
}
// Gira el frente a g grados. Solo mueve la flecha: el encuadre (la cámara) no se toca.
function ponerFrente(g) {
  if (!escena) return;
  frente = ((g % 360) + 360) % 360;
  if (flecha) flecha.rotation.y = frente * Math.PI / 180;
  mostrarFrente();
  estado(T.encuadres.frentePuesto);
}

function aplicar(enc) {
  const objetivo = ponerCamara(cam, escena, enc);
  controles.target.copy(objetivo);
  controles.minDistance = escena.alto * 0.15; controles.maxDistance = escena.alto * 4;
  controles.update();
  sincronizarEje();
}

// El eje Y: sube o baja el encuadre (la cámara y el punto al que mira, juntos) sin cambiar el zoom ni el giro.
// El valor es la altura a la que mira la cámara, en alturas de la figura (0 = pies, 1 = cabeza).
const valorEje = () => escena ? (controles.target.y - escena.origen.y) / escena.alto : 0;
function sincronizarEje() {
  const i = $("enceje"), x = $("enceje_x");
  if (i && escena && controles) i.value = String(valorEje());
  if (x && escena && controles) x.value = String(valorEjeX());
}
// El eje X: mueve el encuadre a izquierda o derecha de la pantalla (la cámara y su punto de mira, juntos), sin
// cambiar el zoom, el giro ni la altura. El valor es la distancia lateral al centro de la figura, en alturas de la figura.
function derechaDeCamara() {
  cam.updateMatrixWorld();
  const d = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
  d.y = 0;
  return d.lengthSq() > 1e-9 ? d.normalize() : new THREE.Vector3(1, 0, 0);
}
const valorEjeX = () => escena
  ? ((controles.target.x - escena.origen.x) * derechaDeCamara().x + (controles.target.z - escena.origen.z) * derechaDeCamara().z) / escena.alto : 0;
function moverEjeX(v) {
  if (!escena) return;
  const d = (Math.max(-1, Math.min(1, v)) - valorEjeX()) * escena.alto, r = derechaDeCamara();
  cam.position.addScaledVector(r, d); controles.target.addScaledVector(r, d);
  controles.update();
  sincronizarEje();
}
function moverEje(v) {
  if (!escena) return;
  const nuevo = escena.origen.y + Math.max(-0.3, Math.min(1.5, v)) * escena.alto, d = nuevo - controles.target.y;
  cam.position.y += d; controles.target.y = nuevo;
  controles.update();
  sincronizarEje();
}

function bucle() {
  if (!abierto || !renderer) return;
  if (escena) {
    controles.update();
    renderer.render(escena.escena, cam);
    if (renderer2) renderer2.render(escena.escena, camBase);
    const m = $("encmini").getContext("2d");           // la ficha, a su tamaño real
    m.clearRect(0, 0, 64, 64); m.drawImage($("enccanvas"), 0, 0, 64, 64);
  }
  requestAnimationFrame(bucle);
}

async function guardar() {
  if (!escena || !nombre) return;
  const n = nombre, ok = await guardarEncuadre(equipo, n, { ...encuadreDeCamara(cam, controles.target, escena), g: frente });
  pintarLista();
  estado(ok ? T.encuadres.guardado(n) : T.encuadres.falloArchivo);
}

