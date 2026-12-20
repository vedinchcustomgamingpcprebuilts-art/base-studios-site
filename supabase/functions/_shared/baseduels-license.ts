export type BaseDuelsLicenseClaim =
  | { kind: "purchase"; purchaseId: string; userId: string }
  | { kind: "owner"; userId: string };

const encoder = new TextEncoder();
const userIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function signingKey(secret: string): Promise<CryptoKey> {
  return await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decodeBase64Url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
  try {
    const binary = atob(value.replaceAll("-", "+").replaceAll("_", "/").padEnd(44, "="));
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

async function sign(secret: string, payload: string): Promise<string> {
  return encodeBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", await signingKey(secret), encoder.encode(payload))));
}

export async function issueBaseDuelsPurchaseLicenseKey(secret: string, purchaseId: number | string, userId: string): Promise<string> {
  const id = String(purchaseId);
  const normalizedUserId = userId.toLowerCase();
  const signature = await sign(secret, `baseduels:purchase:${id}:${normalizedUserId}`);
  return `bd1.p.${id}.${normalizedUserId}.${signature}`;
}

export async function issueBaseDuelsOwnerLicenseKey(secret: string, userId: string): Promise<string> {
  const normalizedUserId = userId.toLowerCase();
  const signature = await sign(secret, `baseduels:owner:${normalizedUserId}`);
  return `bd1.o.${normalizedUserId}.${signature}`;
}

export async function verifyBaseDuelsLicenseKey(secret: string, token: string): Promise<BaseDuelsLicenseClaim | null> {
  const parts = token.split(".");
  let claim: BaseDuelsLicenseClaim;
  let payload: string;
  let signature: string;

  if (parts.length === 5 && parts[0] === "bd1" && parts[1] === "p") {
    const [, , purchaseId, userId, signed] = parts;
    if (!/^\d{1,18}$/.test(purchaseId) || !userIdPattern.test(userId)) return null;
    claim = { kind: "purchase", purchaseId, userId: userId.toLowerCase() };
    payload = `baseduels:purchase:${purchaseId}:${userId.toLowerCase()}`;
    signature = signed;
  } else if (parts.length === 4 && parts[0] === "bd1" && parts[1] === "o") {
    const [, , userId, signed] = parts;
    if (!userIdPattern.test(userId)) return null;
    claim = { kind: "owner", userId: userId.toLowerCase() };
    payload = `baseduels:owner:${userId.toLowerCase()}`;
    signature = signed;
  } else {
    return null;
  }

  const signatureBytes = decodeBase64Url(signature);
  if (!signatureBytes) return null;
  return await crypto.subtle.verify("HMAC", await signingKey(secret), signatureBytes, encoder.encode(payload)) ? claim : null;
}
