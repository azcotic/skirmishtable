/**
 * Enlace a la vista 2D/3D para los módulos de la interfaz que no pueden importar la mesa 3D (por el orden en que se cargan
 * los módulos: src/ui/panels.js). main.js lo conecta. aMapa2D(): si está la mesa 3D, pasa al mapa 2D (lo que se coloca tocando
 * el mapa, como la granada de humo y la Nube de moscas, solo recoge el toque en el mapa 2D).
 */
export const vista = { aMapa2D: () => {} };
