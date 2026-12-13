/** Autenticación Digest SHA-256 de Shelly Gen2+. */
export async function sha256Hex(text) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function parseChallenge(header) {
  if (!header || !/^digest /i.test(header)) return null;
  const params = {};
  for (const [, key, quoted, plain] of header.matchAll(/(\w+)=(?:"([^"]*)"|([^,\s]+))/g)) {
    params[key] = quoted ?? plain;
  }
  return params.realm && params.nonce ? params : null;
}

export async function digestHeader({ challenge, method, uri, username, password, cnonce }) {
  const { realm, nonce } = challenge;
  const clientNonce = cnonce ?? crypto.randomUUID().replaceAll("-", "");
  const nc = "00000001";
  const ha1 = await sha256Hex(`${username}:${realm}:${password}`);
  const ha2 = await sha256Hex(`${method}:${uri}`);
  const response = await sha256Hex(`${ha1}:${nonce}:${nc}:${clientNonce}:auth:${ha2}`);
  return (
    `Digest username="${username}", realm="${realm}", nonce="${nonce}", uri="${uri}", ` +
    `algorithm=SHA-256, qop=auth, nc=${nc}, cnonce="${clientNonce}", response="${response}"`
  );
}
