/**
 * Qué efecto de sprite (src/assets/ui/fx-*.png) se ve en la escena de combate según el NOMBRE del arma: la primera regla
 * que coincide manda ("Pistola de plasma" → plasma, "Rifle láser" → láser). Sin coincidencia: corte en el cuerpo a cuerpo y
 * bólter en el disparo. Sin dependencias: se puede probar solo.
 */
export const TABLA_FX = [
  [/plasma/i, "plasma"],
  [/l[áa]ser|\blas\b/i, "laser"],
  [/fusi[óo]n|melta/i, "plasma"],
  [/llama|incinerad|flamer|fuego/i, "llamas"],
  [/granada|misil|bomba|dinamita|explosiv|mina/i, "explosion"],
  [/b[óo]lter|bolter|autom[áa]tic|ca[ñn][óo]n|pistola|piztola|rifle|escupedardos|dardo|arp[óo]n|jabalina estelar/i, "bolter"],
  [/maza|martillo|pu[ñn]o|bestial|cetro|bast[óo]n|culata|pu[ñn]etazo/i, "impacto"],
  [/espada|hacha|cuchill|filo|sierra|garra|zarpa|lanza|rebanadora|cimitarra|hoja|daga|u[ñn]a|mordisco|colmillo|arma de energ/i, "corte"],
];
export function fxDeArma(nombre, tipo) {
  for (const [re, fx] of TABLA_FX) if (re.test(nombre || "")) return fx;
  return tipo === "fight" ? "corte" : "bolter";
}
// el sonido de esa arma (sonido.js): el mismo reparto; lo que aplasta suena a golpe
export const sonidoDeArma = (nombre, tipo) => (fx => (fx === "impacto" ? "golpe" : fx))(fxDeArma(nombre, tipo));
