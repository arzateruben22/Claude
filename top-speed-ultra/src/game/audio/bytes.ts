// A sound file's bytes: the single-file page carries it as a data URI (decoded here: no request at all, which a host's
// own rules may refuse), a hosted build as a file.
export async function bytesOf(url: string): Promise<ArrayBuffer> {
  const m = /^data:[^;,]*;base64,/.exec(url);
  if (!m) return (await fetch(url)).arrayBuffer();
  const s = atob(url.slice(m[0].length)), out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out.buffer;
}
