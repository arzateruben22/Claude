// Survey stations in metres from the directed path's START, not array indices into sampled vertices.
// Lane 0 is the leftmost. The last column is a driver's look to the right (radians).
export const points = {
  harbor: [
    [15, 33, 'chase', 'West Orangewood, near-side signal and diner', 2, false, .48],
    [13, 9, 'cockpit', 'Northbound, Cometa approach', 2, false, .69],
    [13, 47, 'chase', 'Sol Nuevo west wing', 2, false, .82],
    [10, 144, 'chase', 'Westbound, Cometa on the right', 3, true, .42],
    [11, 249, 'cockpit', 'Southbound, outside approach', 1],
    [12, 25, 'chase', 'Far side of divided crossroads', 0, false, -.59],
    [6, 163, 'cockpit', 'Undivided approach from south'],
    [27, 226, 'cockpit', 'Katella corridor southbound', 1],
    [69, 96, 'chase', 'Gardens and wall', 2, false, -.35],
    [354, 247, 'cockpit', 'Freeway ramps', 2],
    [315, 190, 'chase', 'Downtown angled intersection', 1],
    [198, 101, 'cockpit', 'Northern long view'],
  ],
  diamond: [
    [630, 73, 'chase', 'North through Dupont, venue and west shops', 3, true, .33],
    [630, 16, 'cockpit', 'Southern approach from crossroads'],
    [629, 77, 'chase', 'West to entrance on Orangewood', 5, true, -.47],
    [629, 17, 'cockpit', 'Eastbound shop windows', 5, false, .48],
    [880, 38, 'chase', 'Diamond aisle at the wall', 1, false, .73],
    [880, 16, 'cockpit', 'Parking court turn', 1],
    [880, 18, 'cockpit', 'Return from north end', 1, true],
    [630, 59, 'chase', 'T junction into Diamond', 2, false, -.48],
    [631, 59, 'cockpit', 'Dupont curve and residences', 3, true],
    [632, 72, 'chase', 'Eastern T intersection', 3],
    [628, 142, 'cockpit', 'Orangewood crossroads'],
    [625, 148, 'chase', 'Long view from State College', 1],
  ],
};
export const stations = Object.entries(points).flatMap(([area,list])=>list.map(([id,s,cam,subject,lane,reverse=false,right=0],index)=>({
  point:area+'-'+String(index+1).padStart(2,'0'),id,s,cam,subject,lane,reverse,right
})));
export const lights = {golden:['sunset','clear'], night:['night','clear'], wet:['night','rain'], noon:['day','clear']};
export const sizes = {wide:[852,393], tall:[393,852]};
