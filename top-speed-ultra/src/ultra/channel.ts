// Optional capabilities. No keys, bearer tokens or player identifiers cross
// this boundary, even when Showcase is installed before Accounts.
type Channel={
  invoke<T>(body: Record<string,unknown>): Promise<T>;
  connected(): boolean;
};
let channel: Channel | null=null;
export const showcaseChannel=()=>channel;
export function attachShowcase(c:Channel){
  channel=c;
  window.dispatchEvent(new Event('ocu:cloud'));
}
