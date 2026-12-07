import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string) {
  try {
    const [scheme, salt, digest] = stored.split(":");
    if (scheme !== "scrypt" || !salt || !digest) return false;
    const derived = scryptSync(password, salt, SCRYPT_KEYLEN);
    const expected = Buffer.from(digest, "hex");
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
