// A free local port that `fetch` is willing to call.
//
// Node's fetch follows the Fetch spec and refuses a "bad port" (X11, IRC, SIP...), and on some Windows machines the
// dynamic range starts at 1024, so a server bound to port 0 can land on one of them and the test fails with
// `fetch failed: bad port`. Tests that call their own server through fetch ask for a port here instead of using 0.
import { createServer } from 'node:net';

/** The port blocklist of the Fetch spec. */
export const FETCH_BLOCKED_PORTS = new Set([
  1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77, 79, 87, 95, 101, 102, 103, 104, 109, 110, 111, 113, 115, 117, 119, 123,
  135, 137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531, 532, 540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995,
  1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080,
]);

const freeOsPort = () => new Promise((resolve, reject) => {
  const probe = createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address();
    probe.close(() => resolve(port));
  });
});

/** @returns {Promise<number>} */
export async function safePort() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const port = await freeOsPort();
    if (!FETCH_BLOCKED_PORTS.has(port)) return port;
  }
  throw new Error('No free port that fetch accepts after 50 tries');
}
