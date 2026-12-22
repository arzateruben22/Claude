// src/onfoot/vite.config.ts
const defineConfig = (x) => x;

// src/onfoot/lot57/coords.ts
var ORIGIN = { x: -5100, z: -8350 };
var DATA_VIEW = { x0: -620, x1: 740, z0: -720, z1: 260 };
var PLAN = {
  shed: { x0: -48, x1: -20, z0: -44, z1: 8, eave: 7.2, peak: 9.4 },
  patio: { x0: -48, x1: -20, z0: 8, z1: 17.45 },
  backDoor: { z: -15.7, width: 2.2 },
  yard: { x0: -20, x1: 22, z0: -44, z1: 8 },
  lawn: { x0: 22, x1: 52, z0: -44, z1: -16 },
  trucks: { x0: 22, x1: 52, z0: -14, z1: 8 },
  frontage: { z: -48, x0: -48, x1: 52, gate: [-4, 4] },
  southFence: { z: 10, x0: -20, x1: 52, gate: [-8, -2] },
  eastFence: { x: 52 },
  lotWalk: { z0: 10, z1: 17.85 },
  lot: { x0: -49.5, x1: 57.5, z0: 17.85, z1: 56.4, aisles: [27, 47], aisleW: 7.3, stallW: 2.75, stallD: 5.5 },
  sign: { x: -50.6, z: -48.4 },
  // the pylon, turned 45 degrees to the corner (clear of the forecourt's low wall)
  // Dupont Drive's kerbs beside the lot (the loop's centreline from the data, less half of an 11 m street)
  dupontWestKerb: -56.4,
  dupontEastKerb: 62.8
};
var EDGE = { x0: -5482 - ORIGIN.x, x1: -4812 - ORIGIN.x, z0: -8446 - ORIGIN.z, z1: -8372 - ORIGIN.z };
var L = PLAN.lot;
var ROWS = [
  { z0: L.z0, z1: L.z0 + L.stallD, face: 0 },
  // A: noses north, toward the fence
  { z0: L.aisles[0] + L.aisleW / 2, z1: L.aisles[0] + L.aisleW / 2 + L.stallD, face: Math.PI },
  { z0: L.aisles[1] - L.aisleW / 2 - L.stallD, z1: L.aisles[1] - L.aisleW / 2, face: 0 },
  { z0: L.aisles[1] + L.aisleW / 2, z1: L.aisles[1] + L.aisleW / 2 + L.stallD, face: Math.PI }
];
var median = { z0: ROWS[1].z1, z1: ROWS[2].z0 };
var walk = { x0: -6.6, x1: -3.6 };
var westEdge = -52.4;
var eastEdge = L.x1;
var n = Math.floor((eastEdge - westEdge - 2) / L.stallW);
var x0 = (westEdge + eastEdge - n * L.stallW) / 2;
var gap = Math.floor(((walk.x0 + walk.x1) / 2 - x0) / L.stallW);
var crossX = x0 + (gap + 0.5) * L.stallW;
var PARKING = { westEdge, eastEdge, rows: ROWS, median, walk, n, x0, gap, crossX, mineX: crossX + L.stallW };
var LOT_START = { x: ORIGIN.x + PARKING.mineX, z: ORIGIN.z + L.aisles[0], h: Math.PI / 2 };

// src/onfoot/vite.config.ts
var here = decodeURIComponent(new URL("./", "file:///home/user/Claude/.claude/worktrees/schefin/top-speed-ultra/src/onfoot/vite.config.ts").pathname).replace(/\/$/, "");
var out = decodeURIComponent(new URL("../../dist/onfoot/", "file:///home/user/Claude/.claude/worktrees/schefin/top-speed-ultra/src/onfoot/vite.config.ts").pathname);
var game = decodeURIComponent(new URL("../../", "file:///home/user/Claude/.claude/worktrees/schefin/top-speed-ultra/src/onfoot/vite.config.ts").pathname);
function singleFile() {
  return {
    name: "lot57-single-file",
    enforce: "post",
    generateBundle(_o, bundle) {
      const html = Object.values(bundle).find((b) => b.type === "asset" && b.fileName.endsWith(".html"));
      if (!html || html.type !== "asset") return;
      let src = String(html.source);
      for (const [name, chunk] of Object.entries(bundle)) {
        if (chunk.type !== "chunk") continue;
        const tag = new RegExp(`<script[^>]*src="[^"]*${chunk.fileName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*></script>`);
        const code = chunk.code.replace(/<\/script/gi, "<\\/script");
        src = src.replace(tag, () => `<script type="module">${code}</script>`);
        delete bundle[name];
      }
      html.source = src;
    }
  };
}
function trimSlice() {
  return {
    name: "lot57-trim-slice",
    enforce: "pre",
    transform(code, id) {
      if (!/[\\/]src[\\/]data[\\/]anaheim[\\/]slice\.json$/.test(id.split("?")[0])) return null;
      const S = JSON.parse(code);
      const pad = 60, dm = 10;
      const x02 = (ORIGIN.x + DATA_VIEW.x0 - pad) * dm, x1 = (ORIGIN.x + DATA_VIEW.x1 + pad) * dm;
      const z0 = (ORIGIN.z + DATA_VIEW.z0 - pad) * dm, z1 = (ORIGIN.z + DATA_VIEW.z1 + pad) * dm;
      const near = (p) => {
        if (!p) return false;
        let x = 0, z = 0;
        for (let i = 0; i < p.length; i += 2) {
          x += p[i];
          z += p[i + 1];
          if (x >= x02 && x <= x1 && z >= z0 && z <= z1) return true;
        }
        return false;
      };
      const seg = S.seg.filter((f) => near(f.p)).map((f) => ({ c: f.c, s: f.s, n: f.n, p: f.p, ow: f.ow }));
      const used = new Set(seg.map((f) => f.n).filter((n2) => n2 !== void 0));
      const bld = S.bld.filter((f) => near(f.p)).map((f) => ({ p: f.p, hl: f.hl, h: f.h, mh: f.mh, c: f.c }));
      const landuse = S.landuse.filter((f) => near(f.p)).map((f) => ({ c: f.c, p: f.p }));
      const infra = S.infra.filter((f) => near(f.p)).map((f) => ({ c: f.c, p: f.p, hl: f.hl }));
      const pts = [];
      for (let i = 0; i < S.infra_pts.length; i += 3) {
        const x = S.infra_pts[i + 1], z = S.infra_pts[i + 2];
        if (x >= x02 && x <= x1 && z >= z0 && z <= z1) pts.push(S.infra_pts[i], x, z);
      }
      const D = S.dict;
      const out2 = {
        v: S.v,
        what: S.what,
        attribution: S.attribution,
        licences: S.licences,
        origin: S.origin,
        units: S.units,
        trimmed: "Trimmed at build time to the page's view box and the fields it reads (src/onfoot/vite.config.ts).",
        dict: { seg: D.seg, sub: D.sub, name: D.name.map((n2, i) => used.has(i) ? n2 : ""), bcls: D.bcls, lu: D.lu, infra: D.infra },
        seg,
        bld,
        landuse,
        infra,
        infra_pts: pts
      };
      return { code: JSON.stringify(out2), map: null };
    }
  };
}
var vite_config_default = defineConfig({
  root: here,
  base: "./",
  json: { stringify: true },
  plugins: [trimSlice(), singleFile()],
  build: {
    outDir: out,
    emptyOutDir: true,
    target: "es2020",
    chunkSizeWarningLimit: 4e3,
    assetsInlineLimit: 1e8,
    modulePreload: false,
    rollupOptions: { output: { inlineDynamicImports: true, manualChunks: void 0 } }
  },
  server: { host: "127.0.0.1", port: 5757, fs: { allow: [game] } }
});
export {
  vite_config_default as default,
  trimSlice
};
