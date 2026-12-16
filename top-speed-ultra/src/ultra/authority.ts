// One request shape for the test wallet and a connected account. The remote
// implementation authenticates and derives its own context and receipt IDs.
import type {Action, Context, Ledger} from './rules';
export interface Authority {
  account: string;
  policy(): Partial<Pick<Context,'age'|'country'|'off'>>;
  read(): Promise<Ledger>;
  price(product:string):Promise<string|null>;
  club?:{terms:string;privacy:string;manage:string};
  submit(action: Action,consent?:{parentApproved?:boolean;agreed?:boolean}): Promise<Ledger>;
}
let active: Authority | null = null;
export const authority = () => active;
export function setAuthority(next: Authority | null) {
  active=next;
  window.dispatchEvent(new Event('ocu:authority'));
}
export function funnel(stage:'view'|'review'|'complete'|'cancel',product:string) {
  window.dispatchEvent(new CustomEvent('ocu:funnel',{detail:{stage,product}}));
}
