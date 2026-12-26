// Game design only. Never infer these lane counts from the source map.
// Indices are persistent StreetGraph link ids, including the sign of the direction.
import assert from 'node:assert/strict';
export const widened = new Map();
function add(name,before,ids) {
  for (const id of ids) {
    assert(!widened.has(id), 'Duplicate lane override '+id);
    widened.set(id, {name,before,after:before+Math.sign(before)});
  }
}
add('South Dupont Drive',-1,[628,630,631,632]);

export function widenBoulevards(roads,names) {
  for (const [id,{name,before,after}] of widened) {
    const r=roads[id];
    assert.equal(names[r[0]],name,'Moved link '+id);
    assert.equal(r[1],before,'Review new width for '+name+' '+id);
    r[1]=after;
  }
}
