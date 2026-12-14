import { EAST, SOUTH, type Link } from './StreetGraph';

// Offset is positive into the street for both entries and exits. Only the
// cross-section at the cut needs the exact freeway pose. Local splines use
// decimetre points and can put the far corner of the wall 12 cm out.
export function shoulderRow(road:Link, side:number, offset:number, end:number) {
  const join=road.arrival ?? road.departure!;
  const {ramp,station}=join;
  const row=offset===0 ? ramp.sample(road.arrival?.rampStation ?? station)
    : road.path().sample(station+(road.arrival ? offset : -offset));
  const dx=-Math.cos(row.h), dz=Math.sin(row.h);
  const blend=Math.min(1,1-offset/end);
  const apron=side*road.width, wall=side<0 ? ramp.wallL : ramp.wallR;
  const edge=apron+(wall-apron)*blend;
  const point=(d:number,y:number) => [row.x+dx*d,y,row.z+dz*d];
  // Cancel the city's cross-slope at the rim so both cap corners meet
  // Roads' level Jersey profile. The apron slips under the main pavement.
  const barrier=(over:number,height:number) => {
    const d=edge+over*side*blend;
    return point(d,0.003+(height-0.003-d*(EAST*dx+SOUTH*dz))*blend);
  };
  return {
    inner:point(apron-side*0.4,0.003), foot:point(edge,0.003),
    knee:barrier(0.20,0.33), top:barrier(0.35,0.82), cap:barrier(0.53,0.82),
    back:point(edge+side*0.60*blend,-0.1),
  };
}
