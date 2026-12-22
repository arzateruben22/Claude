// Made by node server/drive/limits.mjs from the game's own cars and cast. Do not edit: run it again.
// Top speeds on the flat in m/s, the highest a car's wheels may leave the road in m. The room server and the page both
// read this file, so they cannot disagree. The Autopilot, nitro and the loop track belong to Pursuit, which never goes online.
export type Tune='race'|'unleashed';
export const CAR_LIMITS:Readonly<Record<string,{top:Record<Tune,number>;lift:Record<Tune,number>}>>={
  'rossini-gt': {top:{race:94.34212172942321,unleashed:94.34212172942321},lift:{race:0,unleashed:0}},
  'rossini-brio': {top:{race:90.0589894029074,unleashed:90.0589894029074},lift:{race:0,unleashed:0}},
  'rossini-corsa': {top:{race:103.50208354850093,unleashed:103.50208354850093},lift:{race:0,unleashed:0}},
  'vela-e': {top:{race:100.26359532733383,unleashed:100.26359532733383},lift:{race:0,unleashed:0}},
  'oc-hyper': {top:{race:103.50208354850093,unleashed:150.32840133139635},lift:{race:0,unleashed:7.5}},
  'rossini-scarlatta': {top:{race:103.50208354850093,unleashed:150.32840133139635},lift:{race:0,unleashed:0}},
};
export const CAST_IDS:readonly string[]=['mateo-reyes','danny-tran','marcus-bell','leila-farahani','jas-cruz','kate-morgan','chad'];
