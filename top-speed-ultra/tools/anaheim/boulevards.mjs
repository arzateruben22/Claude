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
// Keep the original link ids and directions so routes, lots and saves stay stable.
// Tapers continue across short blocks in StreetGraph. Treat divided carriageways
// individually, stopping before a fourth lane would occupy the opposing shoulder.
add('East Orangewood Avenue',-2,[623,627,629,638,639,640,835,836]);
add('East Orangewood Avenue',2,[624,625,626,635,637]);
add('South State College Boulevard',3,[641,642,644,645,841,842,843,854,951,952]);
add('South State College Boulevard',-3,[646]);
add('Rampart Street',-1,[882,884]);
add('North Rampart Street',-1,[883]);
add('Artisan Court',-1,[885,886,887]);
add('South Jacaranda Street',-1,[888]);
add('Anaheim Boulevard',2,[715,718,719,725,726,727,728,729]);
add('Anaheim Boulevard',-2,[733]);
add('South Anaheim Boulevard',2,[708,709,710,721]);
add('East Katella Avenue',3,[688,689,691,696,736,737,738,739,743,958]);
add('West Katella Avenue',3,[47,730,731,732,949]);
// Keep the bends against the cantina island at their existing widths.
add('South Claudina Way',-1,[744]);
add('East Howell Avenue',-1,[899,900]);
add('Haster Street',-1,[756,757]);

// Two simplified backdrop boxes face the new sidewalk. Trim their street face
// and move the centre by half that amount, keeping the back wall in place.
// Decimetres, like drive.json. No change to the source map or measured polygons.
export function setBackFronts(buildings) {
  const trim=(x,z,axis,amount,sign)=>{
    const b=buildings.find(b=>b[0]===x && b[1]===z);
    assert(b,'Review changed frontage at '+x+','+z);
    const angle=b[5]/1000+(axis===3?Math.PI/2:0);
    b[0]+=Math.round(sign*amount*Math.cos(angle)/2);
    b[1]+=Math.round(sign*amount*Math.sin(angle)/2);
    b[axis]-=amount;
  };
  trim(-55873,-85605,2,36,-1); // Artisan, north face
  trim(-54516,-83871,2,18, 1); // State College, west face
}

export function widenBoulevards(roads,names) {
  for (const [id,{name,before,after}] of widened) {
    const r=roads[id];
    assert.equal(names[r[0]],name,'Moved link '+id);
    assert.equal(r[1],before,'Review new width for '+name+' '+id);
    r[1]=after;
  }
}
