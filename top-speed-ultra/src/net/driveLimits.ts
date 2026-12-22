// Made by node server/drive/limits.mjs from the game's own cars and cast. Do not edit: run it again.
// Top speeds on the flat in m/s, the highest a car's wheels may leave the road in m, and the hardest it can speed up in m/s2:
// what its own physics reach flat out down a 10% hill, plus a quarter. The room server and the page both read this file, so
// they cannot disagree. The Autopilot, nitro and the loop track belong to Pursuit, which never goes online.
export type Tune='race'|'unleashed';
export const CAR_LIMITS:Readonly<Record<string,{top:Record<Tune,number>;lift:Record<Tune,number>;pull:Record<Tune,number>}>>={
  'rossini-gt': {top:{race:114.1814524572164,unleashed:114.1814524572164},lift:{race:0,unleashed:0},pull:{race:14.02,unleashed:14.02}},
  'rossini-brio': {top:{race:107.41069974931057,unleashed:107.41069974931057},lift:{race:0,unleashed:0},pull:{race:12.92,unleashed:12.92}},
  'rossini-corsa': {top:{race:127.73200171767682,unleashed:127.73200171767682},lift:{race:0,unleashed:0},pull:{race:14.01,unleashed:14.01}},
  'vela-e': {top:{race:121.00055540613774,unleashed:121.00055540613774},lift:{race:0,unleashed:0},pull:{race:14.76,unleashed:14.76}},
  'oc-hyper': {top:{race:127.73200171767682,unleashed:179.633035207622},lift:{race:0,unleashed:7.5},pull:{race:14.01,unleashed:26.52}},
  'rossini-scarlatta': {top:{race:127.73200171767682,unleashed:179.633035207622},lift:{race:0,unleashed:0},pull:{race:14.01,unleashed:20.13}},
};
export const CAST_IDS:readonly string[]=['mateo-reyes','danny-tran','marcus-bell','leila-farahani','jas-cruz','kate-morgan','chad'];
