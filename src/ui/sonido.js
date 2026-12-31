/**
 * Los sonidos del juego, sintetizados aquí mismo con Web Audio: osciladores y ruido filtrado, sin archivos ni muestras de nadie.
 *
 * - El contexto de audio nace con el primer toque (los navegadores no dejan sonar antes) y se duerme solo tras unos segundos
 *   de silencio o al ocultar la página, para no gastar batería.
 * - Como mucho VOCES sonidos a la vez; el mismo no se repite antes de su pausa mínima.
 * - El altavoz de un teléfono casi no da graves (menos de unos 300 Hz): cada golpe lleva también una capa media que sí se oye.
 * - Volumen y ambiente se eligen en ⚙. No importa nada de la partida: lo puede usar cualquier módulo sin crear ciclos.
 */
import { onOptionChange, options } from './options.js';

const VOLUMEN = { no: 0, bajo: 0.35, alto: 0.95 };
const VOCES = 8, DORMIR = 12000;
let ctx = null, maestro = null, vivas = 0, reloj = null, drone = null;
const ultimo = {};                            // id -> cuándo sonó
export const registro = [];                   // los últimos sonidos que salieron (para comprobarlo sin oírlos)

/* ---------- piezas ---------- */
const ruidos = new WeakMap();                 // un segundo de ruido blanco por contexto
function ruidoBlanco(c) {
  let b = ruidos.get(c);
  if (!b) {
    b = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    ruidos.set(c, b);
  }
  return b;
}
// volumen que sube en `sube` segundos y cae hasta callarse en `dura`
function envolvente(c, t, vol, sube, dura) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + sube);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
  return g;
}
// Cada sonido recibe un pincel: ruido() y tono() programan una capa y recuerdan cuándo acaba la última
function pincel(c, destino, t0) {
  const p = { fin: t0, ultima: null };
  const lanzar = (nodo, g, t, dura) => { g.connect(destino); nodo.start(t); nodo.stop(t + dura + 0.02); if (t + dura > p.fin || !p.ultima) { p.fin = t + dura; p.ultima = nodo; } };
  // f0 -> f1: la frecuencia del filtro o de la nota, de principio a fin
  p.ruido = ({ en = 0, dura, f0, f1 = f0, q = 0.8, filtro = "lowpass", vol, sube = 0.004 }) => {
    const t = t0 + en, s = c.createBufferSource(), f = c.createBiquadFilter(), g = envolvente(c, t, vol, sube, dura);
    s.buffer = ruidoBlanco(c); s.loop = true;
    f.type = filtro; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dura);
    s.connect(f); f.connect(g); lanzar(s, g, t, dura);
  };
  p.tono = ({ en = 0, dura, f0, f1 = f0, onda = "sine", vol, sube = 0.004, brillo = 0 }) => {
    const t = t0 + en, o = c.createOscillator(), g = envolvente(c, t, vol, sube, dura);
    o.type = onda; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dura);
    if (brillo) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = brillo; o.connect(f); f.connect(g); } else o.connect(g);
    lanzar(o, g, t, dura);
  };
  // Una garganta: diente de sierra y soplo por tres formantes (vocal), con temblor y rotura. curva: [[segundos, Hz]…]; vox: pasa por la
  // rejilla del casco (banda estrecha y saturada)
  p.voz = ({ en = 0, dura, curva, formantes, vol, sube = 0.03, temblor = 18, ronco = 0.4, vox = false }) => {
    const t = t0 + en, o = c.createOscillator(), o2 = c.createOscillator(), s = c.createBufferSource(), soplo = c.createGain(), mez = c.createGain(), lfo = c.createOscillator(), prof = c.createGain(), rota = c.createWaveShaper(), g = envolvente(c, t, vol, sube, dura);
    o.type = "sawtooth"; o2.type = "square"; for (const [q, k] of [[o, 1], [o2, 0.503]]) { q.frequency.setValueAtTime(curva[0][1] * k, t); for (const [d, f] of curva.slice(1)) q.frequency.exponentialRampToValueAtTime(f * k, t + d); }
    lfo.frequency.value = temblor; prof.gain.value = curva[0][1] * 0.07; lfo.connect(prof); prof.connect(o.frequency); prof.connect(o2.frequency);
    s.buffer = ruidoBlanco(c); s.loop = true; soplo.gain.value = ronco; s.connect(soplo); soplo.connect(mez); o.connect(mez); const g2 = c.createGain(); g2.gain.value = 0.45; o2.connect(g2); g2.connect(mez);
    const k = new Float32Array(257), d = vox ? 7 : 3; for (let i = 0; i < 257; i++) { const x = i / 128 - 1; k[i] = Math.tanh(x * d); } rota.curve = k; mez.connect(rota);
    let sale = g; if (vox) { const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1150; f.Q.value = 0.75; f.connect(g); sale = f; }
    for (const [f, q, a] of formantes) { const b = c.createBiquadFilter(), m = c.createGain(); b.type = "bandpass"; b.frequency.value = f; b.Q.value = q; m.gain.value = a; rota.connect(b); b.connect(m); m.connect(sale); }
    for (const q of [o2, s, lfo]) { q.start(t); q.stop(t + dura + 0.02); }
    lanzar(o, g, t, dura);
  };
  // Un motor de dientes (motosierra): sierra grave partida a golpes, que baja de vueltas cuando muerde
  p.motor = ({ en = 0, dura, f0, f1, vol }) => {
    const t = t0 + en, g = envolvente(c, t, vol, 0.03, dura), am = c.createGain(), lfo = c.createOscillator(), pr = c.createGain(), fil = c.createBiquadFilter();
    am.gain.value = 0.55; lfo.type = "square"; lfo.frequency.setValueAtTime(f0 * 0.5, t); lfo.frequency.linearRampToValueAtTime(f1 * 0.5, t + dura * 0.55); pr.gain.value = 0.45; lfo.connect(pr); pr.connect(am.gain);
    fil.type = "peaking"; fil.frequency.value = 1500; fil.gain.value = 9; fil.Q.value = 0.9; am.connect(fil); fil.connect(g);
    const nodos = [1, 1.51, 2.02].map(k => { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(f0 * k, t); o.frequency.linearRampToValueAtTime(f1 * k, t + dura * 0.45); o.frequency.linearRampToValueAtTime(f0 * k * 1.1, t + dura); const q = c.createGain(); q.gain.value = 0.34 / k; o.connect(q); q.connect(am); return o; });
    for (const o of [lfo, ...nodos.slice(1)]) { o.start(t); o.stop(t + dura + 0.02); }
    lanzar(nodos[0], g, t, dura);
  };
  return p;
}
const azar = (a, b) => a + Math.random() * (b - a);

/* ---------- los sonidos ---------- */
export const SONIDOS = {
  // ráfaga de tres: estampido grave, chasquido y casquillo
  bolter: p => { for (let i = 0; i < 3; i++) { const en = i * 0.085; p.ruido({ en, dura: 0.13, f0: 3200, f1: 260, vol: 0.55 }); p.tono({ en, dura: 0.12, f0: 170, f1: 48, onda: "triangle", vol: 0.6 });
    p.ruido({ en, dura: 0.03, f0: 3800, filtro: "highpass", vol: 0.18 }); } p.ruido({ en: 0.24, dura: 0.32, f0: 700, f1: 120, vol: 0.14 }); },
  laser: p => { for (const en of [0, 0.1]) { p.tono({ en, dura: 0.17, f0: 2100, f1: 240, onda: "sawtooth", vol: 0.36, brillo: 3400 }); p.ruido({ en, dura: 0.06, f0: 5200, f1: 2400, filtro: "bandpass", vol: 0.16 }); } },
  // carga que sube y descarga que se derrama
  plasma: p => { p.tono({ dura: 0.2, f0: 180, f1: 860, vol: 0.22, sube: 0.12 }); p.tono({ en: 0.17, dura: 0.42, f0: 620, f1: 64, onda: "sawtooth", vol: 0.34, brillo: 1500 });
    p.ruido({ en: 0.17, dura: 0.45, f0: 2600, f1: 240, vol: 0.4 }); },
  llamas: p => { p.ruido({ dura: 0.8, f0: 480, f1: 1150, q: 0.6, filtro: "bandpass", vol: 1.3, sube: 0.12 }); p.ruido({ dura: 0.7, f0: 170, f1: 110, vol: 0.4, sube: 0.08 });
    for (let i = 0; i < 6; i++) p.ruido({ en: azar(0.08, 0.65), dura: 0.035, f0: azar(1500, 3200), q: 3, filtro: "bandpass", vol: 0.22 }); },
  explosion: p => { p.ruido({ dura: 0.95, f0: 2600, f1: 160, vol: 0.85 }); p.tono({ dura: 0.6, f0: 120, f1: 34, vol: 0.5 }); },
  // filo: silbido y acero
  corte: p => { p.ruido({ dura: 0.16, f0: 900, f1: 4600, q: 1.4, filtro: "bandpass", vol: 0.85, sube: 0.05 });
    for (const [f, v] of [[1180, 0.2], [1873, 0.15], [2790, 0.1]]) p.tono({ en: 0.1, dura: 0.38, f0: f, f1: f * 0.985, onda: "triangle", vol: v }); },
  // motosierra: arranca, muerde (el motor cae) y escupe metal
  sierra: p => { p.motor({ dura: 0.85, f0: 176, f1: 104, vol: 1.1 }); p.ruido({ en: 0.16, dura: 0.55, f0: 3600, f1: 2100, q: 2.2, filtro: "bandpass", vol: 1.2, sube: 0.05 }); p.ruido({ en: 0.18, dura: 0.4, f0: 640, f1: 300, vol: 0.4 });
    for (let i = 0; i < 9; i++) p.ruido({ en: 0.16 + i * 0.05, dura: 0.03, f0: azar(2600, 5200), q: 5, filtro: "bandpass", vol: 0.4 }); },
  // campo de energía: zumbido que se abre, descarga y crepitar
  energia: p => { p.tono({ dura: 0.5, f0: 92, f1: 210, onda: "sawtooth", vol: 0.3, sube: 0.05, brillo: 1300 }); p.ruido({ dura: 0.2, f0: 700, f1: 5200, q: 1.2, filtro: "bandpass", vol: 0.7, sube: 0.07 }); p.tono({ en: 0.14, dura: 0.4, f0: 1500, f1: 190, onda: "square", vol: 0.16, brillo: 3200 });
    for (let i = 0; i < 11; i++) p.ruido({ en: 0.13 + azar(0, 0.42), dura: 0.018, f0: azar(3000, 7000), filtro: "highpass", vol: azar(0.2, 0.55) }); },
  garra: p => { for (let i = 0; i < 3; i++) { p.ruido({ en: i * 0.055, dura: 0.11, f0: 1300, f1: 5200, q: 1.6, filtro: "bandpass", vol: 0.7, sube: 0.03 }); } p.ruido({ en: 0.13, dura: 0.24, f0: 900, f1: 240, vol: 0.6 }); },
  disforme: p => { p.tono({ dura: 0.8, f0: 420, f1: 66, onda: "sawtooth", vol: 0.2, sube: 0.1, brillo: 1500 }); p.tono({ dura: 0.8, f0: 433, f1: 71, onda: "sawtooth", vol: 0.2, sube: 0.1, brillo: 1500 }); p.ruido({ dura: 0.7, f0: 300, f1: 2600, q: 3, filtro: "bandpass", vol: 0.55, sube: 0.3 }); p.tono({ en: 0.3, dura: 0.5, f0: 1720, f1: 880, vol: 0.09 }); },
  // acero contra acero: el bloqueo
  acero: p => { p.ruido({ dura: 0.05, f0: 5200, filtro: "highpass", vol: 0.7 }); p.ruido({ dura: 0.16, f0: 1500, f1: 520, q: 0.8, filtro: "bandpass", vol: 0.8 }); for (const [f, v, d] of [[823, 0.2, 0.7], [1377, 0.2, 0.9], [2214, 0.15, 0.75], [3391, 0.1, 0.5], [4870, 0.05, 0.35]]) p.tono({ dura: d, f0: f, f1: f * 0.992, onda: "triangle", vol: v }); },
  sangre: p => { p.ruido({ dura: 0.2, f0: 1100, f1: 260, q: 1.4, filtro: "bandpass", vol: 0.7 }); for (let i = 0; i < 5; i++) p.ruido({ en: 0.08 + i * 0.05, dura: 0.05, f0: azar(320, 900), q: 4, filtro: "bandpass", vol: 0.4 }); },
  // ácido: salpica y chisporrotea al comerse la armadura
  acido: p => { p.ruido({ dura: 0.14, f0: 900, f1: 300, q: 1.6, filtro: "bandpass", vol: 0.7 }); p.ruido({ en: 0.08, dura: 0.75, f0: 5200, f1: 2600, q: 0.8, filtro: "bandpass", vol: 0.55, sube: 0.06 });
    for (let i = 0; i < 12; i++) p.ruido({ en: 0.1 + azar(0, 0.6), dura: 0.025, f0: azar(1800, 5200), q: 5, filtro: "bandpass", vol: azar(0.25, 0.5) }); },
  // los gritos. Marine: por la rejilla del casco, y la voz que se corta con estática
  gritoVox: p => { p.voz({ dura: 1.15, curva: [[0, 190], [0.16, 285], [0.6, 235], [1.1, 92]], formantes: [[720, 6, 1], [1180, 8, 0.8], [2500, 9, 0.5]], vol: 1.9, vox: true, ronco: 0.55, temblor: 23 }); p.ruido({ en: 0.85, dura: 0.42, f0: 1900, q: 1.1, filtro: "bandpass", vol: 0.32 }); for (let i = 0; i < 4; i++) p.ruido({ en: 0.92 + i * 0.08, dura: 0.025, f0: 3600, filtro: "highpass", vol: 0.4 }); },
  // bestia: un bramido grave y ancho
  rugido: p => { p.voz({ dura: 1.4, curva: [[0, 105], [0.22, 172], [0.8, 128], [1.35, 52]], formantes: [[430, 4, 1.1], [860, 5, 0.9], [2100, 6, 0.4]], vol: 1.5, ronco: 1.1, temblor: 31 }); p.ruido({ en: 0.1, dura: 1.1, f0: 520, f1: 180, q: 0.8, filtro: "bandpass", vol: 0.5, sube: 0.12 }); },
  // orko: ¡waaaargh! abierto y destemplado
  alarido: p => p.voz({ dura: 1.25, curva: [[0, 150], [0.2, 330], [0.65, 300], [1.2, 118]], formantes: [[780, 5, 1.1], [1240, 6, 0.9], [2700, 7, 0.55]], vol: 1.5, ronco: 0.9, temblor: 14 }),
  // reptil: chillido agudo que se quiebra
  chillido: p => { p.voz({ dura: 0.95, curva: [[0, 420], [0.12, 980], [0.45, 760], [0.9, 240]], formantes: [[1500, 5, 1], [2700, 6, 0.9], [4100, 7, 0.5]], vol: 1.2, ronco: 0.6, temblor: 41 }); p.ruido({ en: 0.5, dura: 0.5, f0: 4200, f1: 1600, q: 1.2, filtro: "bandpass", vol: 0.3 }); },
  // necrón: la máquina que se apaga
  apagado: p => { p.tono({ dura: 1.2, f0: 640, f1: 38, onda: "square", vol: 0.26, brillo: 1700 }); p.tono({ dura: 1.2, f0: 655, f1: 41, onda: "sawtooth", vol: 0.2, brillo: 1300 }); for (let i = 0; i < 8; i++) p.tono({ en: i * 0.09, dura: 0.05, f0: azar(300, 2600), onda: "square", vol: 0.14, brillo: 4000 }); },
  // armadura vacía: el polvo que se va con un suspiro
  susurro: p => { p.ruido({ dura: 1.5, f0: 2400, f1: 420, q: 2.2, filtro: "bandpass", vol: 0.75, sube: 0.35 }); p.voz({ en: 0.1, dura: 1.2, curva: [[0, 140], [1.1, 78]], formantes: [[600, 7, 0.5], [1700, 9, 0.35]], vol: 0.35, sube: 0.3, ronco: 2.2, temblor: 5 }); },
  // maza, puño o golpe seco
  golpe: p => { p.ruido({ dura: 0.12, f0: 1300, f1: 420, q: 0.7, filtro: "bandpass", vol: 1.1 }); p.tono({ dura: 0.2, f0: 420, f1: 130, onda: "triangle", vol: 0.45 }); p.tono({ dura: 0.24, f0: 130, f1: 48, vol: 0.55 }); },
  impacto: p => { p.ruido({ dura: 0.17, f0: 1700, f1: 480, q: 0.8, filtro: "bandpass", vol: 0.95 }); p.tono({ dura: 0.16, f0: 115, f1: 50, vol: 0.45 }); p.tono({ dura: 0.13, f0: 660, f1: 390, onda: "square", vol: 0.12 }); },
  // la ficha cae: desplome y una campana lúgubre
  baja: p => { p.tono({ dura: 0.55, f0: 150, f1: 34, onda: "triangle", vol: 0.55 }); p.ruido({ en: 0.22, dura: 0.3, f0: 520, f1: 70, vol: 0.5 });
    for (const [f, v] of [[147, 0.16], [294, 0.2], [353, 0.17], [441, 0.1], [882, 0.04]]) p.tono({ en: 0.3, dura: 1.5, f0: f, vol: v, sube: 0.008 }); },
  dados: p => { let en = 0; for (let i = 0; i < 9; i++) { p.ruido({ en, dura: 0.035, f0: azar(1500, 3900), q: 3, filtro: "bandpass", vol: 1.2 - i * 0.1 }); p.tono({ en, dura: 0.035, f0: azar(420, 760), onda: "triangle", vol: 0.24 }); en += azar(0.025, 0.045) + i * 0.006; } },
  // bota blindada
  paso: p => { p.ruido({ dura: 0.09, f0: 820, f1: 380, q: 0.9, filtro: "bandpass", vol: 0.6 }); p.tono({ dura: 0.09, f0: 110, f1: 55, vol: 0.28 }); p.ruido({ en: 0.02, dura: 0.035, f0: 2400, q: 4, filtro: "bandpass", vol: 0.3 }); },
  // la letra que se escribe sola en las escenas de la campaña
  tecla: p => p.tono({ dura: 0.025, f0: 920, f1: 760, onda: "square", vol: 0.05 }),
  boton: p => { p.ruido({ dura: 0.02, f0: 2300, q: 2, filtro: "bandpass", vol: 0.28 }); p.tono({ dura: 0.05, f0: 430, f1: 270, onda: "triangle", vol: 0.16 }); },
  ardid: p => { for (const [f, v] of [[196, 0.15], [294, 0.13], [392, 0.11], [466, 0.07]]) p.tono({ dura: 1, f0: f, f1: f * 1.012, onda: "triangle", vol: v, sube: 0.16 }); p.ruido({ dura: 0.7, f0: 900, f1: 5200, q: 2, filtro: "bandpass", vol: 0.09, sube: 0.35 });
    p.tono({ en: 0.3, dura: 0.7, f0: 1175, vol: 0.06 }); },
  pv: p => { p.tono({ dura: 0.14, f0: 784, onda: "triangle", vol: 0.2 }); p.tono({ en: 0.08, dura: 0.42, f0: 1175, onda: "triangle", vol: 0.2 }); p.tono({ en: 0.08, dura: 0.3, f0: 2350, vol: 0.05 }); },
  victoria: p => { const n = [[196, 0, 0.3], [262, 0.24, 0.3], [330, 0.48, 0.3], [392, 0.72, 1.6], [262, 0.72, 1.6], [330, 0.72, 1.6], [523, 0.95, 1.5]];
    for (const [f, en, dura] of n) { p.tono({ en, dura, f0: f, onda: "sawtooth", vol: 0.17, sube: 0.03, brillo: 1700 }); p.tono({ en, dura, f0: f / 2, onda: "triangle", vol: 0.13, sube: 0.03 }); }
    for (const en of [0, 0.24, 0.48, 0.72]) p.ruido({ en, dura: 0.2, f0: 420, f1: 80, vol: 0.4 }); },
  derrota: p => { for (const [f, en, dura] of [[220, 0, 0.6], [208, 0.45, 0.6], [175, 0.9, 0.7], [131, 1.4, 1.9], [156, 1.4, 1.9]]) { p.tono({ en, dura, f0: f, f1: f * 0.98, onda: "sawtooth", vol: 0.2, sube: 0.06, brillo: 1300 }); }
    p.tono({ en: 1.4, dura: 1.8, f0: 65, vol: 0.16, sube: 0.02 }); p.ruido({ en: 1.4, dura: 0.8, f0: 260, f1: 50, vol: 0.35 }); },
};
// pausa mínima entre dos iguales (ms); lo demás, 45
const PAUSA = { ardid: 700, baja: 220, dados: 250, pv: 200, victoria: 3000, derrota: 3000 };

/* ---------- encender, apagar y sonar ---------- */
function encender() {
  if (!VOLUMEN[options.sonido]) return null;
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      maestro = ctx.createGain();
      const tope = ctx.createDynamicsCompressor();   // varias voces juntas no saturan el altavoz
      tope.threshold.value = -14; tope.ratio.value = 8; tope.attack.value = 0.003; tope.release.value = 0.16;
      maestro.connect(tope); tope.connect(ctx.destination);
    }
    maestro.gain.value = VOLUMEN[options.sonido];
    if (ctx.state === "suspended" && !document.hidden) ctx.resume().catch(() => {});
    clearTimeout(reloj); reloj = setTimeout(dormir, DORMIR);
    ambiente();
    return ctx;
  } catch (e) { return null; }                 // sin Web Audio: el juego sigue mudo
}
function dormir() { if (ctx && !vivas && !(drone && !document.hidden)) ctx.suspend().catch(() => {}); }

/** Hace sonar `id`. vol: 0 a 1, sobre el volumen elegido; demora: segundos. Antes del primer toque no hace nada. */
export function sonar(id, { vol = 1, demora = 0 } = {}) {
  if (!ctx || !SONIDOS[id] || document.hidden || !VOLUMEN[options.sonido] || vivas >= VOCES) return false;
  const ya = performance.now() + demora * 1000;
  if (Math.abs(ya - (ultimo[id] ?? -1e9)) < (PAUSA[id] || 45)) return false;
  if (ctx.state !== "running" && navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;   // aún sin permiso: que no se amontonen
  if (!encender()) return false;
  ultimo[id] = ya;
  const g = ctx.createGain(), p = pincel(ctx, g, ctx.currentTime + 0.005 + demora);
  g.gain.value = vol; g.connect(maestro);
  SONIDOS[id](p);
  vivas++;
  p.ultima.onended = () => { vivas--; g.disconnect(); };
  registro.push({ id, ms: Math.round(ya), vol, vivas }); if (registro.length > 80) registro.shift();
  return true;
}
// para la caja de dados (dicebox.js), que hace sus propios chasquidos: el mismo contexto y el mismo volumen, o null si está mudo
export const salidaDeSonido = () => (ctx && !document.hidden && encender() ? { ctx, maestro } : null);

/* ---------- ambiente: un zumbido grave, muy bajo, como de máquinas lejanas ---------- */
function ambiente() {
  const quiero = options.ambiente === "si" && VOLUMEN[options.sonido] > 0;
  if (quiero === !!drone || !ctx) return;
  if (!quiero) { const d = drone; drone = null; d.g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5); setTimeout(() => { for (const n of d.nodos) n.stop(); d.g.disconnect(); }, 700); return; }
  const g = ctx.createGain(), nodos = [];
  g.gain.setValueAtTime(0, ctx.currentTime); g.gain.linearRampToValueAtTime(0.028, ctx.currentTime + 3); g.connect(maestro);
  for (const f of [55, 55.4, 82.3, 110.7]) { const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = f; o.connect(g); o.start(); nodos.push(o); }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), lento = ctx.createOscillator(), vaiven = ctx.createGain();
  s.buffer = ruidoBlanco(ctx); s.loop = true; f.type = "lowpass"; f.frequency.value = 210;
  lento.frequency.value = 0.07; vaiven.gain.value = 90; lento.connect(vaiven); vaiven.connect(f.frequency);   // el viento sube y baja
  s.connect(f); f.connect(g); s.start(); lento.start(); nodos.push(s, lento);
  drone = { g, nodos };
}

export function wireSonido() {
  // pointerdown no vale como permiso con el dedo en Android: se intenta en cada gesto hasta que arranca (y al volver a la página)
  for (const t of ["pointerdown", "pointerup", "click", "keydown"]) window.addEventListener(t, () => { if (!ctx || ctx.state !== "running") encender(); }, { capture: true, passive: true });
  document.addEventListener("click", ev => {
    const b = ev.isTrusted && ev.target.closest && ev.target.closest("button, select, .tar");
    if (b && !b.closest(".dicemat")) sonar("boton", { vol: 0.7 });
  }, true);
  document.addEventListener("visibilitychange", () => { if (!ctx) return; if (document.hidden) ctx.suspend().catch(() => {}); else if (drone) ctx.resume().catch(() => {}); });
  onOptionChange(k => {
    if (k !== "sonido" && k !== "ambiente") return;
    if (ctx && !VOLUMEN[options.sonido]) { maestro.gain.value = 0; ambiente(); clearTimeout(reloj); reloj = setTimeout(dormir, 1500); return; }
    encender();
    if (k === "sonido") sonar("bolter");       // una muestra del volumen elegido
  });
}

// Comprobación sin oídos: dibuja cada sonido en un contexto sin altavoz y mide su duración, su pico, su energía y
// cuánta de ella queda por encima de 300 Hz, que es lo que da el altavoz de un teléfono
export async function medirSonidos() {
  const r = {};
  for (const id of Object.keys(SONIDOS)) {
    // canal 0: tal cual; canal 1: sin los graves
    const c = new OfflineAudioContext(2, 44100 * 4, 44100), junta = c.createChannelMerger(2), todo = c.createGain(), alto = c.createBiquadFilter();
    alto.type = "highpass"; alto.frequency.value = 300; todo.connect(junta, 0, 0); todo.connect(alto); alto.connect(junta, 0, 1); junta.connect(c.destination);
    SONIDOS[id](pincel(c, todo, 0));
    const b = await c.startRendering(), d = b.getChannelData(0), e = b.getChannelData(1);
    let pico = 0, suma = 0, telefono = 0, fin = 0;
    for (let i = 0; i < d.length; i++) { const v = Math.abs(d[i]); if (v > pico) pico = v; suma += v * v; telefono += e[i] * e[i]; if (v > 0.004) fin = i; }
    r[id] = { ms: Math.round(fin / 44.1), pico: +pico.toFixed(2), rms: +Math.sqrt(suma / (fin || 1)).toFixed(3), telefono: +Math.sqrt(telefono / (fin || 1)).toFixed(3) };
  }
  return r;
}
export const estadoSonido = () => ({ contexto: ctx ? ctx.state : "sin crear", vivas, registro: [...registro] });
