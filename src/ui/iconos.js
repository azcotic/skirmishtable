/**
 * Iconos propios del HUD de la partida (dibujados a mano para este proyecto; nada de terceros).
 * Rejilla de 24×24, trazo de 1,8 en currentColor y algún relleno con opacidad: así toman el color del botón
 * (latón, oro o el de la orden) y se leen igual a 20 px que a 40 px. Los motivos de las órdenes son los mismos
 * que las fichas del mapa 2D (board.js): estrella de cuatro puntas = trabarse, cúpula = ocultarse.
 */
const svg = (cuerpo, extra = "") => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false"${extra}>${cuerpo}</svg>`;
// bota de combate (de perfil, mirando a la derecha): mover
const BOTA = `<path class="r" d="M7 2.5h5.2v7.6l5.6 2.6c1.7.8 2.7 2 2.7 3.6v1.9H4.6v-3.1l2.4-1.4z"/><path d="M4.6 18.2h15.9M4.6 20.8h15.9M7 6.2h5.2M7 9.6h3"/>`;

export const ICONO = {
  mover: svg(BOTA),
  // la bota con estelas de velocidad: correr
  correr: svg(`<g transform="translate(2.4 0)">${BOTA}</g><path d="M1 8.5h3.6M.4 12h3.6M1 15.5h3.6"/>`),
  // bota hacia atrás con flecha: retroceder
  retroceder: svg(`<g transform="matrix(-1 0 0 1 24 0)">${BOTA}</g><path d="M14 4.5h7m-2.6-2.6L21 4.5l-2.6 2.6"/>`),
  // dos cuñas que embisten contra un impacto: cargar
  cargar: svg(`<path class="r" d="M2.5 5l7 7-7 7z"/><path class="r" d="M9.5 5l7 7-7 7z"/><path d="M19 7.2l1.6-2.2M20.8 12h2.4M19 16.8l1.6 2.2"/>`),
  // mira de cuatro brazos: apuntar
  apuntar: svg(`<circle cx="12" cy="12" r="7.2"/><path d="M12 1.8v5.4M12 16.8v5.4M1.8 12h5.4M16.8 12h5.4"/><circle class="r" cx="12" cy="12" r="1.7"/>`),
  // la mira con el fogonazo: disparar
  disparar: svg(`<circle cx="12" cy="12" r="6.4"/><path d="M12 3.2V1.2M12 22.8v-2M3.2 12h-2M22.8 12h-2"/><path class="r" d="M12 7.6l1.3 3.1 3.1 1.3-3.1 1.3-1.3 3.1-1.3-3.1-3.1-1.3 3.1-1.3z"/>`),
  // dos espadas cruzadas: combatir
  combatir: svg(`<path d="M4 3l11.5 11.5M20 3L8.5 14.5"/><path class="r" d="M3 2l3.2.4L17 13.2l-1.4 1.4L4.8 3.8z" opacity=".55"/><path d="M13 16.8l4-4M11 16.8l-4-4M16.4 17.6l3.6 3.6M7.6 17.6L4 21.2"/><path d="M15.2 18.4l1.4-1.4M8.8 18.4l-1.4-1.4"/>`),
  // estrella de cuatro puntas (la ficha de trabarse)
  trabarse: svg(`<path class="r" d="M12 1.8l2.6 7.6 7.6 2.6-7.6 2.6-2.6 7.6-2.6-7.6L1.8 12l7.6-2.6z"/>`),
  // cúpula (la ficha de ocultarse) con su base
  ocultarse: svg(`<path class="r" d="M3.2 16.4a8.8 8.8 0 0 1 17.6 0z"/><path d="M1.8 19.6h20.4"/>`),
  // rayo: acciones únicas y habilidades
  habilidad: svg(`<path class="r" d="M13.6 1.6L4.4 13.4h6.2l-1.8 9 10.8-13h-6.6z"/>`),
  // pistola de perfil con su cargador: cambiar de arma
  arma: svg(`<path class="r" d="M2.6 6.6h15.6l2.2 2v2.6H11l-1.2 1.2v.8l1.4 6.2H6.8l-1.2-6.2L2.6 10z"/><path d="M18.2 6.6V4.4M8 11.2h2"/>`),
  // chevron a la izquierda: volver
  ok: svg(`<path d="M4 12.5l5.4 5.6L20 6.4"/>`),
  girar: svg(`<path d="M19.6 12a7.6 7.6 0 1 1-2.4-5.5M17.6 2.4v4.4h-4.4"/>`),
  volver: svg(`<path d="M15 4l-8 8 8 8"/>`),
  // flecha que da la vuelta: revertir y deshacer
  revertir: svg(`<path d="M8.6 4.4L4 9l4.6 4.6"/><path d="M4.4 9h9.4a6.2 6.2 0 0 1 0 12.4H9"/>`),
  // escudo con la marca de hecho: terminar la activación
  fin: svg(`<path class="r" d="M12 1.8l8.6 3v6.4c0 5.4-3.6 9.2-8.6 11-5-1.8-8.6-5.6-8.6-11V4.8z" opacity=".35"/><path d="M12 1.8l8.6 3v6.4c0 5.4-3.6 9.2-8.6 11-5-1.8-8.6-5.6-8.6-11V4.8z"/><path d="M7.4 12l3.2 3.2 6.2-6.6"/>`),
  // reloj de arena: fin del punto de inflexión
  finPI: svg(`<path d="M5 2h14M5 22h14"/><path class="r" d="M6.6 2.4h10.8c0 5-5.4 6.4-5.4 9.6s5.4 4.6 5.4 9.6H6.6c0-5 5.4-6.4 5.4-9.6S6.6 7.4 6.6 2.4z" opacity=".45"/><path d="M6.6 2.4h10.8c0 5-5.4 6.4-5.4 9.6s5.4 4.6 5.4 9.6H6.6c0-5 5.4-6.4 5.4-9.6S6.6 7.4 6.6 2.4z"/>`),
  // regla con marcas
  regla: svg(`<path d="M2.4 15.4L15.4 2.4l6.2 6.2L8.6 21.6z"/><path d="M6 11.8l2 2M8.6 9.2l1.4 1.4M11.2 6.6l2 2M13.8 4l1.4 1.4"/>`),
  // pergamino: el registro; mapa plegado: ver el mapa
  registro: svg(`<path d="M6 3h10.5A1.5 1.5 0 0 1 18 4.5V17"/><path d="M6 3a2 2 0 0 0-2 2v2h4V5a2 2 0 0 0-2-2z"/><path d="M8 7v12a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-2H12v2a2 2 0 0 1-2 2"/><path d="M11 8h4M11 11.5h4"/>`),
  mapa: svg(`<path d="M2.6 5.4l6.2-2.6 6.4 2.6 6.2-2.6v15.8l-6.2 2.6-6.4-2.6-6.2 2.6z"/><path d="M8.8 2.8v15.8M15.2 5.4v15.8"/>`),
  // dos cartas abiertas: ardides
  ardides: svg(`<path class="r" d="M3 6.8l7.2-2.6 4.4 12.2-7.2 2.6z" opacity=".5"/><path d="M3 6.8l7.2-2.6 4.4 12.2-7.2 2.6z"/><path class="r" d="M11.2 3h7.6v13h-7.6z" opacity=".85"/><path d="M11.2 3h7.6v13h-7.6z"/>`),
  // engranaje: sugerencia de la computadora
  sugerir: svg(`<circle cx="12" cy="12" r="3.4"/><path d="M12 1.8v3.4M12 18.8v3.4M1.8 12h3.4M18.8 12h3.4M4.8 4.8l2.4 2.4M16.8 16.8l2.4 2.4M4.8 19.2l2.4-2.4M16.8 7.2l2.4-2.4"/><circle cx="12" cy="12" r="6.6"/>`),
  // triángulo dentro del engranaje: que juegue la computadora
  jugarIA: svg(`<circle cx="12" cy="12" r="9.6"/><path class="r" d="M9.6 7.4l7 4.6-7 4.6z"/>`),
  // objetivo: anillo con rombo (acciones de misión)
  mision: svg(`<circle cx="12" cy="12" r="9"/><path class="r" d="M12 6.4l5.6 5.6-5.6 5.6L6.4 12z"/>`),
  // Mántifex (Excavar): la garra que abre la tierra hacia arriba (salir) y la espiral que se hunde (bajar)
  emerger: svg(`<path d="M1.8 19.4c2-2.6 4.2-3.6 6-3.4M22.2 19.4c-2-2.6-4.2-3.6-6-3.4M4.4 21.8h15.2"/><path class="r" d="M12 2.2l6 7h-3.4v9.4H9.4V9.2H6z"/>`),
  excavar: svg(`<path d="M1.8 9.4h5M17.2 9.4h5"/><path class="r" d="M12 21.8l-6-7h3.4V4.6h5.2v10.2H18z"/><path d="M3.6 13.2l2 1.4M20.4 13.2l-2 1.4"/>`),
  // alas extendidas: volar
  volar: svg(`<path class="r" d="M12 14.4c-2.6-4.4-6.6-7-10.6-7.4 1 4.2 3.6 7.4 7.4 8.6M12 14.4c2.6-4.4 6.6-7 10.6-7.4-1 4.2-3.6 7.4-7.4 8.6"/><path d="M12 14.4v4.2M5.6 11.2l3 1M18.4 11.2l-3 1"/>`),
  // luna creciente que se desvanece en una flecha: Paso sombrío (Mandrágoras)
  sombra: svg(`<path class="r" d="M10.6 2.6A8.6 8.6 0 1 0 17 16.4 7.2 7.2 0 0 1 10.6 2.6z"/><path d="M14.4 9.4h7.4m-2.8-2.8 2.8 2.8-2.8 2.8"/>`),
  // un muro de ladrillo con una flecha que lo cruza: No hay donde esconderse (Mandrágoras)
  etereo: svg(`<path d="M8 2h8v20H8zM8 7h8M8 17h8M12 2v5M12 17v5"/><path class="r" d="M1.6 10.8h15V8l6 4-6 4v-2.8h-15z"/>`),
  // calavera pequeña (adorno y bajas)
  calavera: svg(`<path class="r" d="M12 2.4c-4.8 0-8 3.2-8 7.6 0 2.4 1 4.2 2.6 5.2v3.2h2.6V20h1.4v-1.6h2.8V20h1.4v-1.6h2.6v-3.2c1.6-1 2.6-2.8 2.6-5.2 0-4.4-3.2-7.6-8-7.6z"/><circle cx="8.6" cy="10.6" r="2" fill="#120c05"/><circle cx="15.4" cy="10.6" r="2" fill="#120c05"/><path d="M12 13.2l-1 2h2z" fill="#120c05"/>`),
  // cruz de dos trazos: quitar la selección / cerrar
  cerrar: svg(`<path d="M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4"/>`),
  // dado: la caja de dados
  dado: svg(`<rect x="3" y="3" width="18" height="18" rx="3.4"/><circle class="r" cx="8" cy="8" r="1.6"/><circle class="r" cx="16" cy="8" r="1.6"/><circle class="r" cx="12" cy="12" r="1.6"/><circle class="r" cx="8" cy="16" r="1.6"/><circle class="r" cx="16" cy="16" r="1.6"/>`),
  // atributos de la franja: bota (movimiento), escudo (salvación), hexágono con punto (LPA), gota (heridas)
  statMov: svg(BOTA),
  // corazón partido por una placa: heridas
  statVida: svg(`<path class="r" d="M12 21C5.4 16 2.6 12.4 2.6 8.6 2.6 5.6 4.8 3.6 7.4 3.6c1.9 0 3.6 1 4.6 2.8 1-1.8 2.7-2.8 4.6-2.8 2.6 0 4.8 2 4.8 5 0 3.8-2.8 7.4-9.4 12.4z"/>`),
  statSalv: svg(`<path class="r" d="M12 2l8.4 3v6.2c0 5.2-3.6 8.8-8.4 10.6-4.8-1.8-8.4-5.4-8.4-10.6V5z" opacity=".4"/><path d="M12 2l8.4 3v6.2c0 5.2-3.6 8.8-8.4 10.6-4.8-1.8-8.4-5.4-8.4-10.6V5z"/>`),
  statLpa: svg(`<path d="M12 2.2l8.6 5v9.6l-8.6 5-8.6-5V7.2z"/><circle class="r" cx="12" cy="12" r="3"/>`),
  // pistola y espada (perfil del arma de la franja)
  distancia: svg(`<path class="r" d="M2.6 6.6h15.6l2.2 2v2.6H11l-1.2 1.2v.8l1.4 6.2H6.8l-1.2-6.2L2.6 10z"/>`),
  cuerpo: svg(`<path d="M18.6 2.6L8 13.2M20.8 4.8l-2.2-2.2M4.6 13.2l6.2 6.2M3.4 20.6l3.8-3.8"/><path class="r" d="M21.4 2.6l-.6 3.2L10 16.6l-2.6-2.6L18.2 3.2z" opacity=".55"/>`),
  // tipos de habilidad en la placa del agente (agentesel.js): curación (cruz con gota), aura o vista (ojo), defensa (escudo con
  // remache), ataque a distancia (mira con bala), cuerpo a cuerpo (puño de cuchilla) y movimiento (ala)
  habCurar: svg(`<path class="r" d="M9.4 3h5.2v6.4H21v5.2h-6.4V21H9.4v-6.4H3V9.4h6.4z" opacity=".35"/><path d="M9.4 3h5.2v6.4H21v5.2h-6.4V21H9.4v-6.4H3V9.4h6.4z"/>`),
  habAura: svg(`<path d="M1.8 12c2.6-4.6 6-6.8 10.2-6.8s7.6 2.2 10.2 6.8c-2.6 4.6-6 6.8-10.2 6.8S4.4 16.6 1.8 12z"/><circle class="r" cx="12" cy="12" r="3.4"/><path d="M12 1.4v2.2M12 20.4v2.2M3.6 3.6l1.6 1.6M20.4 3.6l-1.6 1.6"/>`),
  habDefensa: svg(`<path class="r" d="M12 2l8.4 3v6.2c0 5.2-3.6 8.8-8.4 10.6-4.8-1.8-8.4-5.4-8.4-10.6V5z" opacity=".35"/><path d="M12 2l8.4 3v6.2c0 5.2-3.6 8.8-8.4 10.6-4.8-1.8-8.4-5.4-8.4-10.6V5zM12 6v12M7 10.6h10"/>`),
  habDisparo: svg(`<circle cx="12" cy="12" r="7.6"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/><path class="r" d="M10.6 8.4h2.8v5.2L12 15.6l-1.4-2z"/>`),
  habCombate: svg(`<path d="M5 19l9.6-9.6M14.6 9.4l1.6-5.8 4.2-1.6-1.6 4.2-5.8 1.6"/><path class="r" d="M3.6 17.4l3 3 2.2-2.2-3-3z"/><path d="M8.4 12.8l2.8 2.8"/>`),
  habMover: svg(`<path class="r" d="M2 13.6c3.6-.4 6.4-2.4 8.4-6.4 1 3.2 1 6.2 0 9.2C8 16.4 4.6 15.6 2 13.6z" opacity=".6"/><path d="M10.4 7.2c2.6 3 6 4 11.6 3.2-3 4.2-7.2 6-11.6 6"/><path d="M14 20l4-3.6"/>`),
};

// icono de la acción de un botón (acciones.js); "" si no tiene
export const iconoDe = id => ICONO[id] || "";
