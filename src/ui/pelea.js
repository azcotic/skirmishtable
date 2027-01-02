/**
 * El cuerpo a cuerpo como un duelo que se juega (src/ui/panels.js, doFight): los dos frente a frente, cada éxito es un dado y en
 * tu turno lo arrastras (o lo tocas) hacia el enemigo para golpear, o hacia uno de sus dados para bloquearlo. Cada dado se ve, suena
 * y vibra según el arma; el que cae grita y se deshace. Al final se queda el resultado hasta que el jugador lo cierra.
 *
 * Aquí no se decide ninguna regla: panels.js da las opciones (opcionesCombate), aplica el dado (aplicarCombate) y pasa los pasos
 * que ocurrieron. Las habilidades de los dos van como iconos bajo sus dados (duelo-habilidades.js): al tocarlas dicen qué hacen y, cuando
 * actúan, se encienden y la banda cuenta qué pasó. Si algo falla al dibujar, panels.js sigue con la tarjeta de siempre (tirada.js, elegirCombate).
 */
import { T } from '../i18n/es.js';
import { esAliado } from '../config.js';
import { KINDS } from '../engine/world.js';
import { umbralRenace } from '../engine/dice.js';
import { cuerpoDe as figuraEntera, retrato } from '../view3d/units.js';
import { emblemaDe } from './facciones.js';
import { iconoArmaDe, nombreArma } from './armas.js';
import { state } from '../state.js';
import { escenaAbierta } from './animar.js';
import { ICONO } from './iconos.js';
import { mirarDecision } from './mirar.js';
import { cargarFx, crearFx, cuerpoDe, efectoDeArma } from './fx-canvas.js';
import { habilidadesDuelo } from './duelo-habilidades.js';
import { sonar } from './sonido.js';
import { vibrar } from './tacto.js';

const esc = s => String(s).replace(/[<>&"]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]);
const dormir = ms => new Promise(r => setTimeout(r, ms));
const reducido = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const mover = (el, cuadros, op) => el.animate(cuadros, { easing: "cubic-bezier(.2,.8,.3,1)", ...op, duration: reducido() ? 1 : op.duration }).finished.catch(() => {});
function nuevoDado(v, tipo, k) {
  const b = document.createElement("button");
  b.type = "button"; b.className = `mdie pl-dado ${tipo === "crit" ? "crit" : tipo === "norm" ? "hit" : "miss"}`;
  b.dataset.f = v; b.dataset.tipo = tipo; b.dataset.k = k; b.innerHTML = "<i></i>".repeat(9);
  b.setAttribute("aria-label", T.pelea.dado(v, tipo));
  return b;
}

// est: el combate ya empezado (empezarCombate); ops: [quien ataca, quien contraataca]
export function abrirPelea({ est, ops }) {
  const P = T.pelea, raiz = document.createElement("div"), w = est.pools.map(p => p.w);
  // el aliado abajo (o a la izquierda); si ninguno lo es, quien ataca
  const abajo = esAliado(ops[0].team) || !esAliado(ops[1].team) ? 0 : 1;
  const arma = w.map(x => efectoDeArma(x.name, "fight")), cuerpo = ops.map(o => cuerpoDe(emblemaDe((KINDS[o.kind] || {}).comando), o.name));
  raiz.id = "pelea"; raiz.className = "pelea"; raiz.setAttribute("role", "dialog"); raiz.setAttribute("aria-label", P.titulo);
  // sus habilidades: caben MAX iconos; si hay más, el último es «+N» y las cuenta todas juntas
  const H = [0, 1].map(k => { try { return habilidadesDuelo(est, k, ops); } catch (e) { console.warn("SkirmishTable: habilidades del duelo:", e); return []; } });
  const MAX = 4, aLaVista = k => H[k].length > MAX ? H[k].slice(0, MAX - 1) : H[k];
  const iconos = k => !H[k].length ? "" : `<div class="pl-habs">${aLaVista(k).map(h => `<button type="button" class="pl-hab" data-hab="${esc(h.id)}" aria-label="${esc(P.verHab(h.nombre))}">${h.icono}</button>`).join("")}` +
    (H[k].length > MAX ? `<button type="button" class="pl-hab mas" data-hab="+" aria-label="${esc(P.masHab(H[k].length - MAX + 1))}">+${H[k].length - MAX + 1}</button>` : "") + "</div>";
  const mitad = k => {
    const o = ops[k], r = retrato(o);
    return `<section class="pl-mitad ${k === abajo ? "ali" : "ene"}" data-k="${k}"><header><div><b>${esc(o.name)}</b><span><i></i></span></div><strong></strong></header>` +
      `<div class="pl-fig"><span class="pl-ped"></span>${r ? `<img src="${esc(r)}" alt="" draggable="false">` : `<em>${esc(o.id)}</em>`}</div>` +
      `<div class="pl-mano"><small>${iconoArmaDe(o, w[k])}<span>${nombreArma(w[k])}${w[k].asiste ? ` <b class="pl-asiste">${esc(P.asiste(w[k].asiste))}</b>` : ""}</span></small><div class="pl-dados"></div>${iconos(k)}</div></section>`;
  };
  raiz.innerHTML = `${mitad(1 - abajo)}<div class="pl-banda" aria-live="polite"><b></b><span></span></div>${mitad(abajo)}` +
    `<footer class="pl-pie oculto"><button class="pl-b oro" data-b="golpe"></button><button class="pl-b" data-b="bloqueo"></button><button class="pl-b pl-mapa" data-b="mapa" aria-label="${esc(T.mirar.verTitulo)}">${ICONO.mapa}<small>${esc(T.mirar.corto)}</small></button></footer><div class="pl-tip" role="tooltip" hidden></div>`;
  document.body.appendChild(raiz); document.body.classList.add("en-pelea"); escenaAbierta(true);
  const q = s => raiz.querySelector(s), M = [0, 1].map(k => q(`.pl-mitad[data-k="${k}"]`)), fig = M.map(m => m.querySelector(".pl-fig")), img = M.map(m => m.querySelector("img"));
  // la figura entera, si ya se tiene, en lugar del busto (que sale cortado por los bordes)
  ops.forEach((o, k) => figuraEntera(o).then(u => {
    if (!u || !raiz.isConnected || !o.alive) return;
    if (!img[k]) { fig[k].querySelector("em")?.remove(); img[k] = document.createElement("img"); img[k].alt = ""; img[k].draggable = false; fig[k].appendChild(img[k]); }
    img[k].src = u; img[k].classList.add("entera");
  }));
  const verMapa = q('[data-b="mapa"]'); verMapa.hidden = !!state.leccion; verMapa.onclick = ev => { ev.stopPropagation(); mirarDecision(); };
  const caja = M.map(m => m.querySelector(".pl-dados")), pie = q(".pl-pie"), bot = { golpe: q('[data-b="golpe"]'), bloqueo: q('[data-b="bloqueo"]') };
  const fx = crearFx(raiz), soltarTip = ponerTips();
  cargarFx([...arma.map(a => a.fx), ...cuerpo.map(c => c.sangre), ...cuerpo.map(c => c.extra).filter(Boolean), "chispas", "humo", "rayos", ...(H.flat().some(h => h.id === "acida") ? ["icor"] : [])]);

  const decir = (t, s = "", cls = "") => { const b = q(".pl-banda"); b.className = "pl-banda " + cls; b.firstChild.textContent = t; b.lastChild.textContent = s; };
  const vida = k => {
    const h = Math.max(0, est.vida[k].wounds), p = 100 * h / ops[k].maxW, i = M[k].querySelector("header i");
    i.style.width = p + "%"; i.className = p <= 33 ? "crit" : p <= 66 ? "dano" : ""; M[k].querySelector("strong").textContent = h;
  };
  vida(0); vida(1);
  const vivos = (k, tipo) => [...caja[k].children].filter(d => !d.dataset.ido && (!tipo || d.dataset.tipo === tipo));
  const temblar = f => { if (!reducido()) raiz.animate([{ transform: "none" }, { transform: `translate(${f}px,${-f * .6}px)` }, { transform: `translate(${-f * .8}px,${f * .5}px)` }, { transform: `translate(${f * .4}px,${f * .3}px)` }, { transform: "none" }], { duration: 230 }); };

  /* ---------- las habilidades ---------- */
  // tocar un icono (o pasarle el ratón) explica qué hace; se va al tocar otra cosa
  function ponerTips() {
    const tip = q(".pl-tip"); let de = null;
    const cerrar = () => { tip.hidden = true; if (de) de.classList.remove("abierta"); de = null; };
    const abrir = b => {
      const k = +b.closest(".pl-mitad").dataset.k, lista = b.dataset.hab === "+" ? H[k].slice(MAX - 1) : H[k].filter(h => h.id === b.dataset.hab);
      cerrar(); de = b; b.classList.add("abierta");
      tip.innerHTML = lista.map(h => `<p><b>${esc(h.nombre)}</b>${esc(h.texto)}</p>`).join(""); tip.hidden = false;
      const f = raiz.getBoundingClientRect(), r = b.getBoundingClientRect(), arriba = r.top - f.top - tip.offsetHeight - 8;
      tip.style.left = Math.max(8, Math.min(f.width - tip.offsetWidth - 8, r.left - f.left + r.width / 2 - tip.offsetWidth / 2)) + "px";
      tip.style.top = Math.max(8, arriba >= 8 ? arriba : Math.min(f.height - tip.offsetHeight - 8, r.bottom - f.top + 8)) + "px";
    };
    raiz.addEventListener("click", ev => {
      const b = ev.target.closest(".pl-hab");
      if (!b) return; if (b === de && ev.pointerType !== "mouse") cerrar(); else abrir(b);
    });
    raiz.addEventListener("pointerdown", ev => { if (!ev.target.closest(".pl-hab")) cerrar(); });
    raiz.addEventListener("pointerover", ev => { const b = ev.pointerType === "mouse" && ev.target.closest(".pl-hab"); if (b && b !== de) abrir(b); });
    raiz.addEventListener("pointerout", ev => { if (ev.pointerType === "mouse" && ev.target.closest(".pl-hab")) cerrar(); });
    return cerrar;
  }
  // un dado que se lanza sobre la figura del agente k: cae girando, rebota, cambia de cara y se queda en la suya; brilla si lo logra
  let RUEDA = 900;
  const vistas = new Set();   // la segunda vez que actúa la misma, va más rápido
  async function rodar(k, { v, ok }, ms, dura = RUEDA) {
    const d = nuevoDado(1 + Math.floor(Math.random() * 6), "norm", k), lado = k === abajo ? 1 : -1, quieto = reducido();
    d.className = "mdie pl-dado pl-tirado"; d.tabIndex = -1; fig[k].appendChild(d);
    sonar("dados"); vibrar(12);
    if (!quieto) {
      let cara = +d.dataset.f;
      const caras = setInterval(() => { d.dataset.f = cara = 1 + (cara + Math.floor(Math.random() * 5)) % 6; }, 75);
      setTimeout(() => { clearInterval(caras); d.dataset.f = v; }, dura * .72);
      await mover(d, [{ transform: `translate(${lado * 120}px,-130px) rotate(${lado * -620}deg) scale(.6)`, opacity: 0, easing: "cubic-bezier(.4,0,.9,.6)" }, { transform: `translate(${lado * 46}px,10px) rotate(${lado * -300}deg)`, opacity: 1, offset: .38, easing: "cubic-bezier(.2,.7,.6,1)" },
        { transform: `translate(${lado * 22}px,-44px) rotate(${lado * -130}deg)`, offset: .58, easing: "cubic-bezier(.4,0,.9,.6)" }, { transform: `translate(${lado * 6}px,4px) rotate(${lado * -14}deg)`, offset: .8 }, { transform: "none", opacity: 1 }], { duration: dura, easing: "linear" });
    }
    d.dataset.f = v; d.setAttribute("aria-label", T.pelea.dado(v, ok ? "norm" : "miss")); d.classList.add(ok ? "logra" : "falla"); vibrar(ok ? 30 : 10);
    mover(d, [{ transform: "none" }, { transform: ok ? "scale(1.3)" : "scale(.94)", offset: .3 }, { transform: "none" }], { duration: 260 });
    setTimeout(() => mover(d, [{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: "forwards" }).then(() => d.remove()), Math.max(500, ms - 200));
  }
  // una habilidad del agente k actúa: su icono se enciende, sale grande sobre su figura y la banda dice qué pasó
  const UNA_VEZ = new Set(["aura", "quetzl", "semilla", "maestria", "hojas", "Shock", "Sensory", "resguardo"]);
  // tira: { antes, dados: [{ v, ok, de }] } si depende de dados: ruedan sobre la figura de cada cual antes de saberse qué pasó
  async function actua(k, id, texto, { ok = true, ms = 1150, nombre = "", tira = null } = {}) {
    const h = H[k].find(x => x.id === id), b = M[k].querySelector(`[data-hab="${CSS.escape(id)}"]`) || M[k].querySelector('[data-hab="+"]');
    const repite = vistas.has(k + id); vistas.add(k + id); RUEDA = repite ? 620 : 900; if (repite) ms = Math.round(ms * .68);
    soltarTip(); decir(h ? h.nombre : nombre, tira ? tira.antes : texto, k === abajo ? "mio" : "suyo");
    if (b) {
      b.classList.add("actua"); setTimeout(() => b.classList.remove("actua"), ms + (tira ? RUEDA : 0));
      if (UNA_VEZ.has(id) && b.dataset.hab === id) b.classList.add("gastada");
    }
    if (h) {
      const s = document.createElement("span"); s.className = "pl-invoca" + (ok || tira ? "" : " no"); s.innerHTML = h.icono; fig[k].appendChild(s);
      s.animate([{ opacity: 0, transform: "scale(.3)" }, { opacity: 1, transform: "scale(1.15)", offset: .18 }, { opacity: 1, transform: "scale(1)", offset: .75 }, { opacity: 0, transform: "scale(1.1) translateY(-14px)" }], { duration: ms + (tira ? RUEDA : 0), easing: "ease-out" }).finished.catch(() => {}).then(() => s.remove());
    }
    if (tira) { await Promise.all(tira.dados.map(d => rodar(d.de === undefined ? k : d.de, d, ms))); q(".pl-banda").lastChild.textContent = texto; }
    await dormir(ok ? 330 : 120);
    return () => dormir(Math.max(200, ms - 330));   // lo que queda para leerla
  }
  // el daño que hace una habilidad (no un dado) al agente k
  async function herir(k, dmg, { efecto = cuerpo[k].sangre, son = "sangre", color = "#ff6a4a", semilla = null, furia = null } = {}) {
    const c = fx.centro(fig[k]), tam = Math.max(c.w, c.h);
    fx.sprite(efecto, { x: c.x, y: c.y, tam: tam * 1.05, ms: 800, espejo: k !== abajo }); sonar(son); vibrar([35, 25, 50]);
    fx.texto("−" + dmg, { x: c.x, y: c.y - c.h * .16, tam: 70, demora: 60, ms: 1100, color });
    if (img[k]) mover(img[k], [{ filter: "brightness(2.4) saturate(0)" }, { filter: "brightness(1)" }], { duration: 220 });
    temblar(6); vida(k);
    if (semilla) { await dormir(350); await renacer(k, semilla); }
    if (furia) await (await actua(k, "furia", furia === "gana" ? P.pasa.furiaGana(ops[k].name) : P.pasa.furiaCae(ops[k].name)))();
    if (est.vida[k].alive === false && !fig[k].dataset.fuera) await morir(k, k === abajo ? -1 : 1, c, tam * 1.4);
  }
  // Sangre ácida: brota de quien recibió el golpe (r) y, si sale 5+, salta hasta quien lo dio (k)
  async function salpicar(k, r, { v, ok, semilla, furia }) {
    const fin = await actua(r, "acida", P.pasa.acida(ops[k].name, v, ok), { ok, ms: ok ? 1500 : 1100, tira: { antes: P.tira(5), dados: [{ v, ok }] } });
    const de = fx.centro(fig[r]), a = fx.centro(fig[k]);
    if (ok) {
      sonar("acido");
      for (const [i, e] of [[0, .62], [1, .5], [2, .38]]) fx.sprite("icor", { x: de.x + (i - 1) * 18, y: de.y, vx: (a.x - de.x) / .34, vy: (a.y - de.y) / .34, tam: Math.max(de.w, de.h) * e, ms: 340, demora: i * 45, desde: 2 });
      await dormir(320); await herir(k, 1, { efecto: "icor", son: "acido", color: "#b6f04a", semilla, furia });
    }
    await fin();
  }
  // Semilla de renacimiento (tira 1D6) o Rudo veterano (sin tirar)
  const renacer = async (k, { dado, ok }) => (await actua(k, "semilla", P.pasa.semilla(ops[k].name, dado, ok, umbralRenace(ops[k])), { ok, tira: dado === null ? null : { antes: P.tira(umbralRenace(ops[k])), dados: [{ v: dado, ok }] } }))();
  // lo que ocurre al terminar de luchar (Mordisco, Luchadores salvajes, ¿Ez lo mejor…?, Cazacabezas)
  async function despues(p) {
    const k = p.quien, r = 1 - k, n = ops[r].name;
    if (p.tipo === "estrujar") {   // Jefe Garra: tiradas enfrentadas hasta que no gane, el otro caiga o llegue a 6
      for (const t of p.tiradas) {
        const mejor = t.mios.indexOf(Math.max(...t.mios)), fin = await actua(k, "Squeeze*", P.pasa.estruja(n, Math.max(...t.mios), t.suyo, t.d), { ok: t.d > 0, ms: 1200, tira: { antes: P.tiraEstrujar(t.mios.length), dados: [{ v: t.mios[mejor], ok: t.d > 0 }, { v: t.suyo, ok: !t.d, de: r }] } });
        if (t.d > 0 && !fig[r].dataset.fuera) await herir(r, t.d);
        await fin();
      }
      return;
    }
    if (p.tipo === "duelista") { const fin = await actua(k, "feroz", P.pasa.feroz(n, p.dmg), { nombre: P.feroz }); if (!fig[r].dataset.fuera) await herir(r, p.dmg, { semilla: p.semilla }); return fin(); }      // Cortapieles
    if (p.tipo === "cazacabezas") { const fin = await actua(k, "Headhunter", P.pasa.caza(p.d3, p.curadas), { tira: { antes: P.tiraD3, dados: [{ v: p.d3, ok: true }] } }); vida(k); return fin(); }
    const fin = await actua(k, p.tipo, p.tipo === "mordisco" ? P.pasa.remate(n, p.dado, p.dmg) : P.pasa.dano(n, p.dmg), { ok: p.dmg > 0, ms: 1400, tira: { antes: p.tipo === "mordisco" ? P.tira(5) : P.tiraD3, dados: [{ v: p.tipo === "mordisco" ? p.dado : Math.ceil(p.dado / 2), ok: p.dmg > 0 }] } });
    if (p.dmg > 0) await herir(r, p.dmg, { semilla: p.semilla });
    await fin();
  }

  /* ---------- la entrada: chocan miradas y caen los dados; los fallos se van ---------- */
  function caras(k) {   // los éxitos que quedaron tras las reglas, con los valores de la tirada
    const dados = [...(k ? est.rb : est.ra).dice].sort((x, y) => y - x), p = est.pools[k], usados = dados.splice(0, p.crit + p.norm);
    while (usados.length < p.crit + p.norm) usados.push(p.crit ? 5 : 6);
    return { ok: usados.map((v, i) => [Math.max(v, 2), i < p.crit ? "crit" : "norm"]), no: dados };
  }
  async function entrada() {
    decir(P.titulo, P.versus(w[0].name, w[1].name));
    await Promise.race([Promise.all(img.filter(Boolean).map(i => i.decode ? i.decode().catch(() => {}) : 0)), dormir(500)]);
    for (const k of [0, 1]) mover(fig[k], [{ transform: `translateX(${k === abajo ? -130 : 130}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 420, fill: "backwards" });
    await dormir(330); sonar("dados"); vibrar(15);
    const fallos = [];
    for (const k of [0, 1]) {
      const c = caras(k);
      [...c.ok, ...c.no.map(v => [v, "miss"])].forEach(([v, t], i) => {
        const d = nuevoDado(v, t, k); caja[k].appendChild(d); if (t === "miss") fallos.push(d);
        mover(d, [{ transform: `translate(${(Math.random() - .5) * 90}px,-120px) rotate(${(Math.random() - .5) * 500}deg)`, opacity: 0 }, { transform: "translateY(8px) rotate(0)", opacity: 1, offset: .7 }, { transform: "none", opacity: 1 }], { duration: 480, delay: i * 65, fill: "backwards" });
      });
    }
    await dormir(950);
    await Promise.all(fallos.map(d => mover(d, [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.4)" }], { duration: 260 }).then(() => d.remove())));
    if (est.resguardo) for (const k of [0, 1]) if (est.resguardo[k]) await (await actua(k, "resguardo", P.pasa.resguardo(ops[1 - k].name)))();
  }

  /* ---------- tu turno ---------- */
  function elegir(k, opciones) {
    return new Promise(resolve => {
      const r = 1 - k, dano = c => c === "crit" ? w[k].dmgC : w[k].dmgN, suyo = c => c === "crit" ? w[r].dmgC : w[r].dmgN;
      const golpe = con => opciones.find(o => o.tipo === "golpe" && o.con === con);
      const evita = o => [].concat(o.contra).reduce((s, c) => s + suyo(c), 0);
      // el bloqueo de ese dado contra ese otro; si un escudo anula dos, el que más daño evita
      const bloqueo = (con, contra) => opciones.filter(o => o.tipo === "bloqueo" && o.con === con && (!contra || [].concat(o.contra).includes(contra))).sort((x, y) => evita(y) - evita(x))[0];
      let sel = null, arr = null;
      raiz.classList.add("tu-turno"); pie.classList.remove("oculto");
      const nota = o => o.tipo === "golpe" ? (dano(o.con) >= est.vida[r].wounds && !(est.rasgos && est.rasgos[r] || {}).furia ? P.remata(dano(o.con)) : P.golpea(dano(o.con), Math.max(1, est.vida[r].wounds - dano(o.con)))) : P.evita(evita(o), [].concat(o.contra).length);
      const pista = t => { q(".pl-banda").lastChild.textContent = t; };
      const pintar = () => {
        const con = sel && sel.dataset.tipo, g = con && golpe(con), b = con && bloqueo(con);
        for (const d of vivos(k)) { d.classList.toggle("sel", d === sel); d.classList.toggle("puede", !!(golpe(d.dataset.tipo) || bloqueo(d.dataset.tipo))); }
        for (const d of vivos(r)) d.classList.toggle("blanco", !!(con && bloqueo(con, d.dataset.tipo)));
        fig[r].classList.toggle("blanco", !!g);
        bot.golpe.disabled = !g; bot.bloqueo.disabled = !b;
        bot.golpe.innerHTML = `${P.golpear}<small>${g ? esc(P.dano(dano(con))) : "—"}</small>`;
        bot.bloqueo.innerHTML = `${P.bloquear}<small>${esc(b ? P.anula(evita(b)) : w[k].bocajarro ? P.bocaNoBloquea : P.nadaQueBloquear)}</small>`;
        decir(P.tuTurno, P.pista, "mio");
      };
      const fin = o => {
        for (const [t, f] of oyentes) raiz.removeEventListener(t, f);
        raiz.classList.remove("tu-turno", "arrastrando"); pie.classList.add("oculto"); fig[r].classList.remove("blanco", "encima");
        for (const d of raiz.querySelectorAll(".pl-dado")) d.classList.remove("puede", "blanco", "sel", "encima");
        resolve({ op: o.op, dado: sel, contra: o.contra });
      };
      // qué hay debajo del dedo: uno de sus dados o, en cualquier otro punto de su mitad, él
      const debajo = (x, y) => {
        for (const e of document.elementsFromPoint(x, y)) { const d = e.closest && e.closest(".pl-dado.blanco"); if (d) return d; }
        const f = M[r].getBoundingClientRect();
        return x > f.left && x < f.right && y > f.top && y < f.bottom && golpe(sel.dataset.tipo) ? fig[r] : null;
      };
      const jugada = e => !e ? null : e === fig[r] ? { op: golpe(sel.dataset.tipo) } : { op: bloqueo(sel.dataset.tipo, e.dataset.tipo), contra: e };
      const marcar = e => {
        for (const x of raiz.querySelectorAll(".encima")) if (x !== e) x.classList.remove("encima");
        if (e && !e.classList.contains("encima")) { e.classList.add("encima"); vibrar(8); }
        const j = jugada(e); pista(j ? nota(j.op) : P.pista);
      };
      const oyentes = [
        ["pointerdown", ev => {
          const d = ev.target.closest(".pl-dado.puede");
          if (!d) return;
          ev.preventDefault(); if (sel !== d) sonar("boton");
          sel = d; arr = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, va: false }; pintar();
          try { raiz.setPointerCapture(ev.pointerId); } catch (e) { /* el dedo ya no está */ }
        }],
        ["pointermove", ev => {
          if (!arr || ev.pointerId !== arr.id) return;
          const dx = ev.clientX - arr.x, dy = ev.clientY - arr.y;
          if (!arr.va && Math.hypot(dx, dy) < 8) return;
          arr.va = true; raiz.classList.add("arrastrando"); sel.style.transform = `translate(${dx}px,${dy}px) scale(1.18)`;
          marcar(debajo(ev.clientX, ev.clientY));
        }],
        ["pointerup", ev => {
          if (!arr || ev.pointerId !== arr.id) return;
          const va = arr.va; arr = null; raiz.classList.remove("arrastrando");
          if (!va) return;
          const j = jugada(debajo(ev.clientX, ev.clientY));
          if (j && j.op) return fin(j);
          mover(sel, [{ transform: sel.style.transform }, { transform: "none" }], { duration: 180 }); sel.style.transform = ""; marcar(null);
        }],
        ["pointercancel", () => { if (!arr) return; arr = null; raiz.classList.remove("arrastrando"); sel.style.transform = ""; marcar(null); }],
        ["click", ev => {   // también tocando: los botones, un dado suyo o su figura
          if (!sel) return;
          const b = ev.target.closest(".pl-b"), d = ev.target.closest(".pl-dado.blanco");
          if (b && !b.disabled) {
            const op = b.dataset.b === "golpe" ? golpe(sel.dataset.tipo) : bloqueo(sel.dataset.tipo);
            if (op) fin({ op, contra: op.tipo === "bloqueo" ? vivos(r, [].concat(op.contra)[0])[0] : null });
          } else if (d) fin({ op: bloqueo(sel.dataset.tipo, d.dataset.tipo), contra: d });
          else if (ev.target.closest(".pl-fig.blanco")) fin({ op: golpe(sel.dataset.tipo) });
        }],
      ];
      for (const [t, f] of oyentes) raiz.addEventListener(t, f);
      sel = vivos(k).find(d => golpe(d.dataset.tipo) || bloqueo(d.dataset.tipo)) || null;
      pintar(); vibrar(20);
    });
  }

  /* ---------- lo que pasa con cada dado ---------- */
  const gastar = d => { if (d) { d.dataset.ido = 1; d.style.visibility = "hidden"; } };
  const color = d => d.dataset.tipo === "crit" ? "#e9b54a" : +d.dataset.k === abajo ? "#6fc48b" : "#d9573c";
  async function volar(d, a) {
    const x0 = d.style.transform || "none", ini = fx.centro(d);
    d.style.transform = ""; for (const an of d.getAnimations()) an.cancel();
    const base = fx.centro(d);
    await mover(d, [{ transform: x0, zIndex: 9 }, { transform: `translate(${a.x - base.x}px,${a.y - base.y}px) scale(1.25)`, zIndex: 9 }],
      { duration: Math.max(110, Math.min(280, Math.hypot(a.x - ini.x, a.y - ini.y) * .7)), easing: "cubic-bezier(.5,0,.9,.5)", fill: "forwards" });
  }

  async function golpear(k, paso, dado) {
    const r = 1 - k, yo = ops[k].name, otro = ops[r].name;
    if (paso.maestria || paso.sensorial) await actua(k, paso.maestria ? "maestria" : "Sensory", P.pasa.otroGolpe(yo));
    const luego = async (q, id, t, op) => (await actua(q, id, t, op))();
    // las que cambian el daño de este golpe van antes de que caiga; las demás, después
    for (const id of ["baja", "quetzl"]) if (paso[id]) await luego(r, id, P.pasa.menos(otro, paso[id] === true ? 1 : paso[id]));
    if (paso.asqueroso) { const { v, min, ok } = paso.asqueroso; await luego(r, "asqueroso", v === null ? P.pasa.menos(otro, 1) : P.pasa.resiste(otro, v, min, ok), { ok, tira: v === null ? null : { antes: P.tira(min), dados: [{ v, ok }] } }); }
    if (paso.cabPega) await luego(k, "cabreado", P.pasa.cabPega(yo, paso.cabPega.mas), { nombre: P.cabreado, tira: { antes: P.tiraD3, dados: [{ v: paso.cabPega.v, ok: true }] } });
    if (paso.cabAguanta) await luego(r, "cabreado", P.pasa.cabAguanta(otro, paso.cabAguanta.menos), { nombre: P.cabreado, tira: { antes: P.tira(), dados: [{ v: paso.cabAguanta.v, ok: true }] } });
    if (paso.machaca) await luego(k, "Crush*", P.pasa.machaca(paso.machaca.yo, paso.machaca.rival, paso.machaca.mas), { ok: paso.machaca.mas > 0, tira: { antes: P.tiranDos, dados: [{ v: paso.machaca.yo - (paso.machaca.bono || 0), ok: paso.machaca.mas > 0 }, { v: paso.machaca.rival, ok: !paso.machaca.mas, de: r }] } });
    await impactar(k, paso, dado);
    if (paso.traga) { const { v, ok } = paso.traga; await luego(k, "Swallow Whole*", P.pasa.traga(yo, otro, v, ok), { ok, tira: { antes: P.tira(), dados: [{ v, ok }] } }); if (ok) vida(r); }
    if (paso.aura) await luego(r, "aura", P.pasa.aura(otro));
    if (paso.furia) await luego(r, "furia", paso.furia === "gana" ? P.pasa.furiaGana(otro) : P.pasa.furiaCae(otro));
    if (paso.acida) await salpicar(k, r, paso.acida);
  }
  async function impactar(k, paso, dado) {
    const r = 1 - k, c = fx.centro(fig[r]), yo = fx.centro(fig[k]), hacia = k === abajo ? 1 : -1, crit = paso.con === "crit", A = arma[k];
    if (dado) {   // embiste: toma impulso, se le echa encima y vuelve
      const dx = c.x - yo.x, dy = c.y - yo.y;
      mover(fig[k], [{ transform: "none" }, { transform: `translate(${dx * -.07}px,${dy * -.07}px)`, offset: .3 }, { transform: `translate(${dx * .42}px,${dy * .42}px) scale(1.06)`, offset: .58 }, { transform: "none" }], { duration: 600 });
      await volar(dado, c); gastar(dado);
    }
    const muere = (est.vida[r].wounds <= 0 || est.vida[r].alive === false) && !fig[r].dataset.fuera, tam = Math.max(c.w, c.h) * (crit ? 1.75 : 1.4);
    fx.sprite(A.fx, { x: c.x, y: c.y, tam, espejo: hacia < 0, giro: (Math.random() - .5) * .5, ms: A.fx === "sierra" ? 820 : 560 });
    sonar(A.son);
    if (paso.dmg > 0) {
      fx.sprite(cuerpo[r].sangre, { x: c.x + hacia * 8, y: c.y, tam: tam * (crit ? .95 : .78), espejo: hacia < 0, ms: 700, demora: 60 });
      sonar("sangre", { vol: .7, demora: .07 });
      if (crit) {   // el crítico: un segundo tajo cruzado y chispas
        fx.sprite(A.fx, { x: c.x, y: c.y, tam: tam * .9, espejo: hacia > 0, giro: 2.2, demora: 110, ms: 520 });
        fx.sprite("chispas", { x: c.x, y: c.y, tam: tam * .8, demora: 60 });
      }
      fx.texto("−" + paso.dmg, { x: c.x, y: c.y - c.h * .16, tam: crit ? 104 : 78, demora: 60, ms: muere ? 1500 : 1000 });
      if (img[r]) mover(img[r], [{ filter: "brightness(3.2) saturate(0)" }, { filter: "brightness(1)" }], { duration: 200 });
      mover(fig[r], [{ transform: "none" }, { transform: `translate(${hacia * 16}px,-5px) rotate(${hacia * 3}deg)`, offset: .25 }, { transform: "none" }], { duration: 330 });
      temblar(crit ? 13 : 7); vibrar(crit ? [55, 35, 80] : 45);
      if (!muere) fx.frenar(.05, crit ? 110 : 65);
      vida(r);
    } else {
      fx.sprite("chispas", { x: c.x, y: c.y, tam: tam * .6 });
      fx.texto(paso.aura ? P.ignorado : P.sinDano, { x: c.x, y: c.y, tam: 36, color: "#cfc4aa" });
    }
    if (paso.semilla) { await dormir(350); await renacer(r, paso.semilla); }
    if (paso.furia === "gana" || (paso.semilla && paso.semilla.ok)) fx.texto(P.resiste, { x: c.x, y: c.y + c.h * .25, tam: 40, color: "#ffd77a", ms: 1300 });
    if (muere) return morir(r, hacia, c, tam);
    await dormir(crit ? 620 : 500);
    if (paso.choque) {   // Choque: se lleva también un éxito del rival
      const d = vivos(r, "norm")[0] || vivos(r)[0];
      if (d) {
        await actua(k, "Shock", P.pasa.choque(ops[r].name), { nombre: P.choque });
        const x = fx.centro(d);
        fx.sprite("rayos", { x: x.x, y: x.y, tam: 150, ms: 420 }); fx.romper(x.x, x.y, color(d)); sonar("acero"); vibrar(30); gastar(d);
        await dormir(420);
      }
    }
  }
  async function morir(r, hacia, c, tam) {   // cámara lenta, el grito y la figura que se deshace
    const Q = cuerpo[r];
    fig[r].dataset.fuera = 1; fx.frenar(.4, 800);
    sonar(Q.grito); sonar("baja", { demora: .55, vol: .8 }); vibrar([90, 60, 140, 60, 260]);
    for (const [i, dx, dy, e] of [[0, .1, -.2, .95], [1, .22, .05, .8], [2, -.2, .2, .7], [3, -.12, -.28, .6]]) fx.sprite(Q.sangre, { x: c.x + dx * c.w, y: c.y + dy * c.h, tam: tam * e, giro: [0, .8, 2.7, -2.2][i] * hacia, demora: 20 + i * 55, ms: 820, desde: 3, alfa: .92, espejo: hacia < 0 });
    if (Q.extra) fx.sprite(Q.extra, { x: c.x, y: c.y, tam: tam * 1.2, demora: 90, ms: 900 });
    if (img[r]) { fx.deshacer(img[r], { empuje: hacia * 170, espejo: r !== abajo, ceniza: Q.ceniza }); img[r].style.visibility = "hidden"; }
    fx.sprite("humo", { x: c.x, y: c.y + c.h * .2, tam: tam * 1.3, demora: 260, ms: 1500, vy: -26, alfa: .8 });
    temblar(16);
    await dormir(1500);
    const s = document.createElement("b"); s.className = "ec-baja"; s.textContent = T.escenaCombate.baja; fig[r].appendChild(s);
    sonar("golpe"); vibrar(40);
    await dormir(420);
  }
  async function bloquear(k, paso, dado, contra) {
    const r = 1 - k, caen = [], dos = [].concat(paso.contra).length > 1;
    if (paso.hojas) await actua(k, "hojas", P.pasa.hojas); else if (dos) await actua(k, "Shield*", P.pasa.dos);
    else if (paso.con === "norm" && paso.contra === "crit") await actua(k, "duelista", P.pasa.duelista);
    for (const [i, t] of [].concat(paso.contra).entries()) { const d = i === 0 && contra && !contra.dataset.ido ? contra : vivos(r, t).find(x => !caen.includes(x)); if (d) caen.push(d); }
    const a = fx.centro(caen[0] || caja[r]);
    if (dado) await volar(dado, a);
    sonar("acero"); vibrar([25, 20, 45]); temblar(5); fx.frenar(.05, 70);
    fx.sprite("chispas", { x: a.x, y: a.y, tam: 250, ms: 520 });
    if (dado) { fx.romper(a.x, a.y, color(dado)); gastar(dado); }
    for (const d of caen) { const x = fx.centro(d); fx.romper(x.x, x.y, color(d)); gastar(d); }
    fx.texto(P.bloqueado, { x: raiz.clientWidth / 2, y: a.y + (r === abajo ? -62 : 62), tam: 44, color: k === abajo ? "#8ff0a4" : "#ffb199", ms: 950 });
    await dormir(620);
  }

  const escena = {
    entrada, elegir,
    // la computadora levanta el dado que va a usar, para que se vea venir
    async rival(k, op) {
      const d = vivos(k, op.con)[0];
      decir(P.turnoDe(ops[k].name), op.tipo === "golpe" ? P.vaAGolpear : P.vaABloquear, "suyo");
      if (d) { d.classList.add("sel"); await mover(d, [{ transform: "none" }, { transform: "translateY(-10px) scale(1.15)" }], { duration: 260, fill: "forwards" }); }
      await dormir(430);
      if (d) d.classList.remove("sel");
      return { op, dado: d };
    },
    // pasos: lo que apuntó aplicarCombate con este dado (puede encadenar otro golpe)
    async mostrar(pasos, eleccion) {
      let e = eleccion || {};
      for (const p of pasos) {
        if (p.tipo !== "golpe" && p.tipo !== "bloqueo") { await despues(p); continue; }
        const d = e.dado && !e.dado.dataset.ido ? e.dado : vivos(p.quien, p.con)[0];
        if (p.tipo === "golpe") await golpear(p.quien, p, d); else await bloquear(p.quien, p, d, e.contra);
        e = {};
      }
      // si una regla cambió los éxitos por su cuenta, los dados que sobran se van
      for (const k of [0, 1]) for (const t of ["crit", "norm"]) for (const d of vivos(k, t).slice(Math.max(0, est.pools[k][t]))) gastar(d);
    },
    // el resultado; se queda hasta que el jugador toca Continuar
    final({ resumen, reglas = [] }) {
      for (const k of [0, 1]) { const h = ops[k].alive ? ops[k].wounds : 0; if (h !== est.vida[k].wounds) { est.vida[k].wounds = h; vida(k); } for (const d of vivos(k)) d.style.opacity = .35; }
      raiz.classList.add("terminada");
      const b = q(".pl-banda"); b.className = "pl-banda fin";
      b.innerHTML = `${reglas.length ? `<div class="ec-reglas">${reglas.map((r, i) => `<em style="--n:${i}">${esc(r)}</em>`).join("")}</div>` : ""}<p>${resumen}</p>`;
      pie.innerHTML = `<button class="pl-b oro" data-b="seguir">${T.escenaCombate.continuar}</button>`; pie.classList.remove("oculto");
      pie.firstChild.onclick = escena.cerrar;
    },
    cerrar() {
      if (!document.body.classList.contains("en-pelea")) return;
      document.body.classList.remove("en-pelea"); fx.quitar(); raiz.style.pointerEvents = "none";
      mover(raiz, [{ opacity: 1 }, { opacity: 0 }], { duration: 180 }).then(() => raiz.remove());
      escenaAbierta(false);
    },
  };
  return escena;
}
