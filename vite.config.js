import { defineConfig } from 'vite';
import os from 'node:os';
import { aplazarCDN, inlineIntoHtml } from './scripts/inline-plugin.js';
import { guardarEncuadres } from './scripts/guardar-encuadres-plugin.js';

// The production build is one self-contained HTML file (all JS and CSS inlined), so it
// can be opened from disk, dropped on any static host, or published as a Claude artifact.
// three.js and the fonts still load from their CDNs (see index.html).
export default defineConfig({
  plugins: [aplazarCDN(), inlineIntoHtml(), guardarEncuadres()],
  // servidor de desarrollo detrás de un túnel (probar desde el teléfono): Vite rechaza los
  // dominios que no conoce; estos son los de los túneles habituales
  // (el archivo de encuadres lo escribe la pantalla #/encuadres: que no recargue la página mientras se edita)
  server: { watch: { ignored: ['**/src/data/retrato-encuadres.js'] }, allowedHosts: ['.devtunnels.ms', '.trycloudflare.com', '.ngrok-free.app', '.ngrok.app', '.loca.lt'] },
  // inlineDynamicImports: todo en un solo archivo aunque haya import() (un trozo aparte daba 404 en el sitio publicado)
  build: { target: 'es2020', outDir: 'dist', cssCodeSplit: false, modulePreload: false, assetsInlineLimit: 100000000,
    rollupOptions: { output: { inlineDynamicImports: true } } },
  // Pocos workers a propósito: las pruebas pesadas (rutas, IA, mapas) son de CPU/memoria; con un worker por núcleo
  // se pelean entre sí y todo tarda 2-5 veces más (y salta el timeout). VITEST_MAX_WORKERS lo cambia.
  test: {
    include: ['tests/unit/**/*.test.js'], environment: 'node',
    fsModuleCache: true,   // guarda las transformaciones entre ejecuciones
    // sin aislamiento entre archivos: cada worker reutiliza los módulos ya cargados (el import/transform dominaba: 53 s -> 15 s).
    // Los archivos no deben depender de estado global ajeno; si uno lo necesita, que lo restablezca en beforeEach.
    isolate: false,
    maxWorkers: Number(process.env.VITEST_MAX_WORKERS) || Math.max(2, Math.min(4, Math.floor(os.availableParallelism() / 2))),
    testTimeout: 30000,    // con el equipo cargado una prueba de rutas puede pasar de los 5 s por defecto
  },
});
