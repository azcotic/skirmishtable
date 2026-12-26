/**
 * Reduce una malla a un presupuesto de triángulos por agrupamiento de vértices en una rejilla (vertex clustering):
 * todos los vértices que caen en la misma celda se funden en uno, y los triángulos que quedan con dos esquinas en la
 * misma celda desaparecen. El tamaño de la celda se busca (bisección) hasta que el resultado cabe en el presupuesto.
 *
 * Para no estropear la textura ni las aristas vivas, dentro de una celda solo se funden los vértices de la misma
 * «isla» (pedazo de malla conectado por índices: el OBJ y Unity separan los vértices en las costuras de UV y en las
 * aristas duras). La posición del vértice fundido es la misma para todas las islas de la celda (así las costuras no
 * se abren); la UV y la normal son el promedio de los vértices de esa isla en esa celda.
 *
 * Corre en el worker de src/import/unity-worker.js. Entrada y salida: { pos, nrm, uv, idx } (Float32Array /
 * Uint32Array). Devuelve la misma malla si ya cabe o si algo sale mal.
 */
export function simplificar(m, presupuesto) {
  const nTri = m.idx.length / 3;
  if (!(presupuesto > 0) || !Number.isFinite(presupuesto) || nTri <= presupuesto) return m;
  const n = m.pos.length / 3, pos = m.pos, idx = m.idx;
  const isla = islas(n, idx);
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const lado = Math.max(x1 - x0, y1 - y0, z1 - z0) || 1;
  const caja = { x0, y0, z0, lado };
  // bisección sobre las celdas por lado: la mayor rejilla que deja el resultado dentro del presupuesto
  let lo = 2, hi = 1024, mejor = null;
  for (let it = 0; it < 12 && lo <= hi; it++) {
    const r = (lo + hi) >> 1, res = agrupar(m, isla, caja, r);
    if (res.tris <= presupuesto) { mejor = { r, res }; lo = r + 1; } else hi = r - 1;
  }
  if (!mejor) mejor = { r: 2, res: agrupar(m, isla, caja, 2) };
  return construir(m, isla, caja, mejor.r);
}

// Islas: componentes conexas del grafo de índices (unión-búsqueda)
function islas(n, idx) {
  const p = new Int32Array(n);
  for (let i = 0; i < n; i++) p[i] = i;
  const raiz = a => { while (p[a] !== a) { p[a] = p[p[a]]; a = p[a]; } return a; };
  for (let t = 0; t < idx.length; t += 3) {
    const a = raiz(idx[t]), b = raiz(idx[t + 1]), c = raiz(idx[t + 2]);
    if (a !== b) p[b] = a;
    const c2 = raiz(c), a2 = raiz(a);
    if (c2 !== a2) p[c2] = a2;
  }
  // renumera de 0 a k-1
  const num = new Int32Array(n).fill(-1), out = new Int32Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) { const r = raiz(i); if (num[r] < 0) num[r] = k++; out[i] = num[r]; }
  // demasiadas islas (malla sin vértices compartidos): se agrupa solo por celda, para que la clave siga siendo exacta
  if (k > 4e6) { out.fill(0); k = 1; }
  out.cuantas = k;
  return out;
}

const celdaDe = (pos, i, caja, r) => {
  const f = r / caja.lado * 0.999999;
  const cx = Math.floor((pos[i * 3] - caja.x0) * f), cy = Math.floor((pos[i * 3 + 1] - caja.y0) * f), cz = Math.floor((pos[i * 3 + 2] - caja.z0) * f);
  return (cx * r + cy) * r + cz;
};

// Asigna a cada vértice su grupo (celda + isla) y cuenta los triángulos que sobreviven
function agrupar(m, isla, caja, r) {
  const n = m.pos.length / 3, grupo = new Int32Array(n), celda = new Float64Array(n), mapa = new Map(), k = isla.cuantas;
  let g = 0;
  for (let i = 0; i < n; i++) {
    const c = celdaDe(m.pos, i, caja, r);
    celda[i] = c;
    const clave = c * k + isla[i];   // r ≤ 1024 y k ≤ 4·10⁶: r³·k < 2⁵³, la clave es exacta
    let v = mapa.get(clave);
    if (v === undefined) { v = g++; mapa.set(clave, v); }
    grupo[i] = v;
  }
  let tris = 0;
  for (let t = 0; t < m.idx.length; t += 3) {
    const a = grupo[m.idx[t]], b = grupo[m.idx[t + 1]], c = grupo[m.idx[t + 2]];
    if (a !== b && b !== c && a !== c) tris++;
  }
  return { grupo, celda, grupos: g, tris };
}

function construir(m, isla, caja, r) {
  const { grupo, celda, grupos } = agrupar(m, isla, caja, r);
  const n = m.pos.length / 3;
  // posición: promedio de TODOS los vértices de la celda (compartida por las islas)
  const sumaCelda = new Map();
  for (let i = 0; i < n; i++) {
    let s = sumaCelda.get(celda[i]);
    if (!s) sumaCelda.set(celda[i], s = [0, 0, 0, 0]);
    s[0] += m.pos[i * 3]; s[1] += m.pos[i * 3 + 1]; s[2] += m.pos[i * 3 + 2]; s[3]++;
  }
  const P = new Float32Array(grupos * 3), N = new Float32Array(grupos * 3), U = new Float32Array(grupos * 2), cuenta = new Uint32Array(grupos);
  const hecho = new Uint8Array(grupos);
  for (let i = 0; i < n; i++) {
    const v = grupo[i];
    if (!hecho[v]) {
      hecho[v] = 1;
      const s = sumaCelda.get(celda[i]);
      P[v * 3] = s[0] / s[3]; P[v * 3 + 1] = s[1] / s[3]; P[v * 3 + 2] = s[2] / s[3];
    }
    N[v * 3] += m.nrm[i * 3]; N[v * 3 + 1] += m.nrm[i * 3 + 1]; N[v * 3 + 2] += m.nrm[i * 3 + 2];
    U[v * 2] += m.uv[i * 2]; U[v * 2 + 1] += m.uv[i * 2 + 1];
    cuenta[v]++;
  }
  for (let v = 0; v < grupos; v++) {
    U[v * 2] /= cuenta[v]; U[v * 2 + 1] /= cuenta[v];
    const l = Math.hypot(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]);
    if (l > 1e-9) { N[v * 3] /= l; N[v * 3 + 1] /= l; N[v * 3 + 2] /= l; } else N[v * 3 + 1] = 1;
  }
  // triángulos que sobreviven, sin repetidos (mismo trío en el mismo sentido)
  const out = [], vistos = new Set();
  for (let t = 0; t < m.idx.length; t += 3) {
    const a = grupo[m.idx[t]], b = grupo[m.idx[t + 1]], c = grupo[m.idx[t + 2]];
    if (a === b || b === c || a === c) continue;
    // rotación canónica: el menor primero, conservando el sentido
    const k = a < b && a < c ? `${a},${b},${c}` : b < c ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (vistos.has(k)) continue;
    vistos.add(k);
    out.push(a, b, c);
  }
  // quita los vértices que ya no usa ningún triángulo
  const nuevo = new Int32Array(grupos).fill(-1);
  let k = 0;
  for (const v of out) if (nuevo[v] < 0) nuevo[v] = k++;
  const pos = new Float32Array(k * 3), nrm = new Float32Array(k * 3), uv = new Float32Array(k * 2);
  for (let v = 0; v < grupos; v++) {
    const w = nuevo[v];
    if (w < 0) continue;
    pos[w * 3] = P[v * 3]; pos[w * 3 + 1] = P[v * 3 + 1]; pos[w * 3 + 2] = P[v * 3 + 2];
    nrm[w * 3] = N[v * 3]; nrm[w * 3 + 1] = N[v * 3 + 1]; nrm[w * 3 + 2] = N[v * 3 + 2];
    uv[w * 2] = U[v * 2]; uv[w * 2 + 1] = U[v * 2 + 1];
  }
  const idx = k < 65536 ? new Uint16Array(out.length) : new Uint32Array(out.length);
  for (let i = 0; i < out.length; i++) idx[i] = nuevo[out[i]];
  return { ...m, pos, nrm, uv, idx };
}
