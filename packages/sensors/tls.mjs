/**
 * TLS / cert health sensor.
 *
 * Connects to host:443, retrieves the cert, surfaces:
 *   - Issuer
 *   - Valid-from / valid-to
 *   - Days until expiration
 *   - Subject + SANs (covers altHosts)
 *   - Protocol negotiated (TLS 1.2 / 1.3)
 *
 * Verdict via expiration:
 *   - >30d: green
 *   - 7-30d: yellow
 *   - <7d: red
 *   - expired: red
 */

import tls from 'node:tls';

function tlsConnect(host, options = {}) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({
      host,
      port: 443,
      servername: host,
      timeout: options.timeoutMs ?? 5000,
    }, () => {
      const cert = socket.getPeerCertificate(true);
      const protocol = socket.getProtocol();
      socket.end();
      resolve({ cert, protocol });
    });
    socket.on('error', reject);
    socket.on('timeout', () => {
      socket.destroy(new Error('TLS handshake timeout'));
    });
  });
}

export async function collectTls({ host }) {
  const out = { fetchedAt: new Date().toISOString(), host };
  try {
    const { cert, protocol } = await tlsConnect(host);
    if (!cert || !cert.valid_from) {
      return { ...out, error: 'No certificate received' };
    }
    const validFrom = new Date(cert.valid_from);
    const validTo = new Date(cert.valid_to);
    const daysUntilExpiry = Math.floor((validTo - Date.now()) / 86400000);

    let verdict = 'green';
    if (daysUntilExpiry < 0) verdict = 'red';
    else if (daysUntilExpiry < 7) verdict = 'red';
    else if (daysUntilExpiry < 30) verdict = 'yellow';

    return {
      ...out,
      protocol,
      issuer: cert.issuer?.CN ?? cert.issuer?.O ?? 'unknown',
      subject: cert.subject?.CN ?? 'unknown',
      sans: (cert.subjectaltname ?? '').split(',').map(s => s.replace(/^DNS:/, '').trim()).filter(Boolean),
      validFrom: validFrom.toISOString(),
      validTo: validTo.toISOString(),
      daysUntilExpiry,
      verdict,
    };
  } catch (err) {
    return { ...out, error: err.message, verdict: 'red' };
  }
}
