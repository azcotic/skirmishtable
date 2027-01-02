/**
 * GENERADO por scripts/tts-armageddon.mjs: no lo edites. Las piezas de la zona de aniquilación Armageddon:
 *   names  : qué es cada una (en inglés, como en volkus-pieces.js; src/i18n/es.js las traduce)
 *   kinds  : su clase de terreno según las reglas oficiales (heavy = pesado, light = ligero)
 *   techos : piezas macizas con un techo al que se sube, y su altura en medias pulgadas (buildLevels, src/engine/grid.js)
 *   hunde  : pulgadas que baja el dibujo 3D de la pieza para que su piso coincida con la altura de las reglas
 *   hijas  : mallas que completan el modelo de la pieza; se dibujan en su mismo sitio y no cuentan como terreno aparte
 * La huella de cada una (todas sus mallas juntas) está en fine-pieces.js.
 */
export const ARMAGEDDON_PIECES = {
  names: {
    "3D7F5B56786D24FA": "Heavy wreck",
    "25AC6576DEE9AA73": "Light debris",
    "878263259FF6F9D8": "Light debris",
    "28142715360C77CC": "Heavy wreck",
    "1F2E124A6EC2D9D0": "Small ruin",
    "D4CF564B025BE8A2": "Light debris",
    "458DB3C0B08DDDD6": "Bunker",
    "C1BE7616F8B69F6C": "Large ruin",
    "6A01721A244A3CAC": "Light wreck",
    "77635818E2DE4C1D": "Light wreck",
    "705BA3B2E6B6C763": "Light wreck",
    "3185311B30374D09": "Heavy wreck",
    "2B302A5E0A518715": "Small ruin",
  },
  kinds: {
    "3D7F5B56786D24FA": "heavy",
    "25AC6576DEE9AA73": "light",
    "878263259FF6F9D8": "light",
    "28142715360C77CC": "heavy",
    "1F2E124A6EC2D9D0": "heavy",
    "D4CF564B025BE8A2": "light",
    "458DB3C0B08DDDD6": "heavy",
    "C1BE7616F8B69F6C": "heavy",
    "6A01721A244A3CAC": "light",
    "77635818E2DE4C1D": "light",
    "705BA3B2E6B6C763": "light",
    "3185311B30374D09": "heavy",
    "2B302A5E0A518715": "heavy",
  },
  techos: {
    "458DB3C0B08DDDD6": 5,
  },
  hunde: {
    "C1BE7616F8B69F6C": 0.25,
  },
  hijas: {
    "3D7F5B56786D24FA": ["49070A93BD92D204"],
    "28142715360C77CC": ["8A2C5BEFA9646106"],
    "1F2E124A6EC2D9D0": ["33A1F5A83757499B","D80FB4DFE80D5234"],
    "458DB3C0B08DDDD6": ["2FD3191635BA8FDE","947B5058432C50C5"],
    "C1BE7616F8B69F6C": ["00D2F2E7921A2426","C798722C8C8497FB"],
    "77635818E2DE4C1D": ["CF5DA44B46BDE17C"],
    "705BA3B2E6B6C763": ["887C59FD72CE2F09"],
    "3185311B30374D09": ["9299B1D95F887CE2"],
    "2B302A5E0A518715": ["A8218DEFB9449AB0","5483829130709FAA"],
  },
};
