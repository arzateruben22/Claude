// Whose name is whose (owner's brief, 2026-12-21, owner-refs/briefs/people-variety-2026-12-21.md: "Names match the person
// (a woman isn't called Marco)"). Every first name the venues use, with who it suits: a woman's, a man's or either's, and,
// for names that point somewhere, where a family is from. A guest's look is drawn from their name (wardrobe.ts), never the
// other way round, so nobody's name had to change: the regulars a player has met keep theirs. Names that could be
// anyone's in Orange County (Kevin, Ashley, Grace) are marked 'any' and go to every face.
// Pure data; nobody here is a real person.
import { hash32 } from '../engine/sim/rng';

/** where a family's from, as far as a look needs it */
export type Roots = 'any' | 'latin' | 'viet' | 'korean' | 'chinese' | 'japanese' | 'indian' | 'mideast' | 'black' | 'white';
export interface NameInfo { sex: 'f' | 'm' | 'x'; roots: Roots }

const T = (sex: NameInfo['sex'], roots: Roots, names: string): [string, NameInfo][] => names.split(' ').map((n) => [n, { sex, roots }]);
/** the bar's 200 (engine/sim/names.ts) and Diamond Boulevard's (lot57/talk.ts) */
export const NAME_INFO: ReadonlyMap<string, NameInfo> = new Map([
  ...T('f', 'any', 'Abby Amy Angela Andrea Ashley Brooke Carol Chloe Christina Cindy Claire Dana Diana Emily Emma Erica Esther Eva Fiona Gina Grace Hannah Helen Irene Jade Jasmine Jen Jenna Joanna Joy Julia Karen Kathy Kayla Kim Laura Lauren Leah Lily Lisa Maya Megan Melissa Mia Natalie Nicole Nina Olivia Rachel Rebecca Ruby Sabrina Samantha Sara Shannon Steph Tanya Tina Vivian Lena June Paige Tessa Jessica Kate'),
  ...T('f', 'latin', 'Adriana Alicia Alma Ana Ariana Bianca Brenda Camila Carmen Cristina Daniela Elena Elisa Gabby Isabel Karina Lucia Maria Mariana Marisol Monica Paola Sofia Teresa Valeria Vanessa Dani Rosa Ximena Lupe'),
  ...T('f', 'viet', 'Hoa Linh Thao Trinh'), ...T('f', 'chinese', 'Mei'), ...T('f', 'indian', 'Deepa Priya'), ...T('f', 'mideast', 'Aisha Fatima Nadia Yasmin Noor'), ...T('f', 'korean', 'Soo'), ...T('f', 'black', 'Imani'), ...T('f', 'white', 'Bridget'),
  ...T('m', 'any', 'Aaron Adam Aiden Alan Andre Anthony Ben Brandon Brian Bryan Caleb Cody Connor Dan Daniel David Derek Dominic Dylan Eddie Eli Elijah Eric Erik Ethan Felix Frank Greg Henry Ian Isaac Jack James Jason Jeremy Jesse Joe Julian Justin Kevin Kyle Leo Logan Lucas Luke Mark Matt Michael Mike Nate Nathan Noah Oliver Paul Peter Phil Ray Rick Rob Ryan Sean Steve Tom Tony Tyler Will Wes'),
  ...T('m', 'latin', 'Alejandro Arturo Carlos Cesar Diego Eduardo Fernando Gabriel Hector Hugo Ivan Javier Jorge Jose Juan Luis Miguel Oscar Pablo Rafael Ramon Ricardo Sergio Victor Marco Tomás Beto'),
  ...T('m', 'viet', 'Duc Huy'), ...T('m', 'japanese', 'Hiro Kenji'), ...T('m', 'korean', 'Sung'), ...T('m', 'indian', 'Raj'), ...T('m', 'mideast', 'Amir Omar'), ...T('m', 'black', 'Malik'), ...T('m', 'white', 'Walt'),
  ...T('x', 'any', 'Alex Chris Jamie Jordan Quinn Sam Jules'), ...T('x', 'viet', 'Anh Tran'), ...T('x', 'korean', 'Ji-woo Min'),
]);
/** who a name suits (a name we don't know suits anyone) */
export const nameInfo = (name: string): NameInfo => NAME_INFO.get(name) ?? { sex: 'x', roots: 'any' };
/** a woman or a man, from the name; a name either could have, from the person's seed */
export function sexOf(name: string, seed: number): 'f' | 'm' {
  const s = nameInfo(name).sex;
  return s === 'x' ? (hash32('sex', name, seed) & 1 ? 'f' : 'm') : s;
}

/**
 * Diamond Boulevard's 31 guests, one name each (until 2026-12-21 twelve names went round the 31 by turns, whoever they
 * fell on). The first groups keep the names they had; the order is the roster's (lot57/npcs.ts ROSTER).
 */
export const LOT_NAMES: readonly string[] = [
  'Dani', 'Jules', 'Rosa',                     // by the barrel table in the yard
  'Kenji', 'Lena', 'Eli',                      // on the lawn by the bag toss
  'Noor', 'Marco', 'Tomás',                    // at the barrel table by the lawn
  'Priya', 'Andre', 'Sam',                     // at a barrel table in the Shed
  'Trinh', 'Wes',                              // by the third truck slot
  'Paige', 'Beto', 'June', 'Malik',            // at table 6
  'Ximena', 'Huy', 'Bridget',                  // at table 11
  'Lupe', 'Walt',                              // at a picnic table by the trucks
  'Imani', 'Felix',                            // at the bar
  'Soo', 'Ivan',                               // on the lawn chairs
  'Tessa', 'Omar',                             // at table 3
  'Marisol', 'Greg',                           // at table 9
];
