export type EssenceLicenseProduct = "essencecore" | "essenceessentials" | "vortex-anticheat" | "essenceteams";

export type VerifiedLicenseClaim =
  | { kind: "purchase"; purchaseId: string; userId: string; product: EssenceLicenseProduct }
  | { kind: "owner"; userId: string; product: EssenceLicenseProduct };

const encoder = new TextEncoder();
const productPattern = /^(essencecore|essenceessentials|vortex-anticheat|essenceteams)$/;
const userIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function importSigningKey(secret: string): Promise<CryptoKey> {
  return await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decodeBase64Url(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
  try {
    const padded = value.replaceAll("-", "+").replaceAll("_", "/").padEnd(44, "=");
    const binary = atob(padded);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

async function sign(secret: string, payload: string): Promise<string> {
  const key = await importSigningKey(secret);
  return encodeBase64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(payload))));
}

export async function issuePurchaseLicenseKey(
  secret: string,
  purchaseId: number | string,
  userId: string,
  product: EssenceLicenseProduct,
): Promise<string> {
  const id = String(purchaseId);
  const normalizedUserId = userId.toLowerCase();
  const signature = await sign(secret, `purchase:${id}:${normalizedUserId}:${product}`);
  return `bs1.p.${id}.${normalizedUserId}.${product}.${signature}`;
}

export async function issueOwnerLicenseKey(
  secret: string,
  userId: string,
  product: EssenceLicenseProduct,
): Promise<string> {
  const normalizedUserId = userId.toLowerCase();
  const signature = await sign(secret, `owner:${normalizedUserId}:${product}`);
  return `bs1.o.${normalizedUserId}.${product}.${signature}`;
}

export async function verifyLicenseKey(
  secret: string,
  token: string,
): Promise<VerifiedLicenseClaim | null> {
  const parts = token.split(".");
  let claim: VerifiedLicenseClaim;
  let signature: string;
  let payload: string;

  if (parts.length === 6 && parts[0] === "bs1" && parts[1] === "p") {
    const [, , purchaseId, userId, product, signed] = parts;
    if (!/^\d{1,18}$/.test(purchaseId) || !userIdPattern.test(userId) || !productPattern.test(product)) return null;
    claim = { kind: "purchase", purchaseId, userId: userId.toLowerCase(), product: product as EssenceLicenseProduct };
    signature = signed;
    payload = `purchase:${purchaseId}:${userId.toLowerCase()}:${product}`;
  } else if (parts.length === 5 && parts[0] === "bs1" && parts[1] === "o") {
    const [, , userId, product, signed] = parts;
    if (!userIdPattern.test(userId) || !productPattern.test(product)) return null;
    claim = { kind: "owner", userId: userId.toLowerCase(), product: product as EssenceLicenseProduct };
    signature = signed;
    payload = `owner:${userId.toLowerCase()}:${product}`;
  } else {
    return null;
  }

  const signatureBytes = decodeBase64Url(signature);
  if (!signatureBytes) return null;
  const key = await importSigningKey(secret);
  const valid = await crypto.subtle.verify("HMAC", key, signatureBytes, encoder.encode(payload));
  return valid ? claim : null;
}
