import common from './ranks/common.webp';
import rare from './ranks/rare.webp';
import epic from './ranks/epic.webp';
import ultra from './ranks/ultra.webp';
import './ranks.css';

// These assignments let the independent viewers render without the wallet.
// tests/ultra-rarity.mjs checks every placement against the economic catalog.
const ranks={common,rare,epic,ultra};
export type Rank=keyof typeof ranks;
const groups: Record<Rank,readonly string[]>={
  common:['coastal_plate_frame','coastline_tee','orange_grove_tee','archive_steel'],
  rare:['pacific_tide_underglow','nightwave_bomber','pier_club_jacket','rooftop_key','archive_blue_hour'],
  epic:['prism_garage_lighting','prism_street_set','santa_ana_set','tempesta','luna','oc_halo','archive_orchid'],
  ultra:['aurora_wrap','aurora_shift_set','high_tide_set','archive_afterlight'],
};
export const rankOf=(id:string)=>(Object.keys(groups) as Rank[]).find(t=>groups[t].includes(id));

export function Rarity({id='',tier,compact=false}:{id?:string;tier?:Rank;compact?:boolean}){
  const r=tier??rankOf(id);
  if(!r)return null;
  const label=r[0].toUpperCase()+r.slice(1);
  return <span className={'oc-rank'+(compact?' oc-rank-icon':'')} data-rank={r} title={label}>
    <img src={ranks[r]} width="24" height="24" alt={compact?label:''}/>
    {!compact&&<span>{label}</span>}
  </span>;
}
