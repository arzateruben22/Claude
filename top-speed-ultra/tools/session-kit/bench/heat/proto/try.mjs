const t0 = performance.now();
const M = await import('./game.mjs');
console.log('imported in', (performance.now() - t0).toFixed(0), 'ms', Object.keys(M).length);
console.log(Object.getOwnPropertyNames(M.Game.prototype).length, 'methods', typeof M.Game.prototype.simulate, typeof M.Game.prototype.pursuitTick);
