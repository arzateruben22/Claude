/* For tests: certificates made on the spot, and an encrypted door in front of the test database.

     const papers = makePapers(folder);          // null when there is no openssl on this computer
     papers.ca, papers.otherCa                   two authorities, as text. Only the first one signed anything here
     papers.here, papers.elsewhere               { key, cert } for this computer, and for another name
     const door = await openDoor(papers.here);   door.port, door.close()

   The local test database speaks without encryption and other test files use it at the same
   moment, so it stays as it is. The door does what a database with a certificate does: it
   answers the driver's question for encryption with yes, shows its certificate, and passes
   everything on to 127.0.0.1:54329. Nothing made here is kept or used anywhere else. */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import tls from "node:tls";

const DATABASE = { host: "127.0.0.1", port: 54329 };
const WANTS_TLS = 80877103; // the number Postgres clients send to ask for encryption

export function makePapers(folder) {
  const openssl = (...args) => {
    const done = spawnSync("openssl", args, { cwd: folder, encoding: "utf8" });
    if (done.error) return false;
    if (done.status !== 0) throw new Error("openssl " + args[0] + ": " + done.stderr);
    return true;
  };
  if (!openssl("version")) return null;
  const read = (name) => fs.readFileSync(path.join(folder, name), "utf8");
  const authority = (name) => openssl("req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-days", "2",
    "-subj", "/CN=Test authority " + name, "-addext", "keyUsage=critical,keyCertSign,cRLSign", "-keyout", name + ".key", "-out", name + ".crt");
  const signed = (name, names) => {
    openssl("req", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-subj", "/CN=" + name, "-keyout", name + ".key", "-out", name + ".csr");
    fs.writeFileSync(path.join(folder, name + ".ext"), "basicConstraints=CA:FALSE\nsubjectAltName=" + names + "\n");
    openssl("x509", "-req", "-in", name + ".csr", "-CA", "ca.crt", "-CAkey", "ca.key", "-CAcreateserial", "-days", "2", "-extfile", name + ".ext", "-out", name + ".crt");
    return { key: read(name + ".key"), cert: read(name + ".crt") };
  };
  authority("ca");
  authority("other");
  return { ca: read("ca.crt"), otherCa: read("other.crt"), here: signed("here", "DNS:localhost,IP:127.0.0.1"), elsewhere: signed("elsewhere", "DNS:database.example") };
}

export async function openDoor({ key, cert }) {
  const context = tls.createSecureContext({ key, cert });
  const open = new Set();
  const keep = (socket) => {
    open.add(socket);
    socket.on("close", () => open.delete(socket));
    socket.on("error", () => socket.destroy()); // a caller who does not like the certificate hangs up
    return socket;
  };
  const server = net.createServer((plain) => {
    keep(plain).once("data", (first) => {
      if (first.length !== 8 || first.readInt32BE(4) !== WANTS_TLS) return plain.destroy();
      plain.write("S");
      const inside = keep(new tls.TLSSocket(plain, { isServer: true, secureContext: context }));
      const database = keep(net.connect(DATABASE));
      inside.pipe(database).pipe(inside);
      return null;
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    port: server.address().port,
    close: () => new Promise((resolve) => {
      server.close(resolve);
      for (const socket of open) socket.destroy();
    })
  };
}
