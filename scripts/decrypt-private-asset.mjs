import { createDecipheriv } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [outputPath] = process.argv.slice(2);
const key = Buffer.from(process.env.ESSENCECORE_PACKAGE_KEY || "", "base64");
if (!outputPath || key.length !== 32) throw new Error("A 32-byte package key and output path are required.");

const packed = readFileSync("downloads/essencecore.zip.enc");
if (packed.subarray(0, 6).toString("ascii") !== "BSENC1" || packed.length < 34) {
  throw new Error("Encrypted EssenceCore package has an invalid header.");
}

const iv = packed.subarray(6, 18);
const tag = packed.subarray(18, 34);
const ciphertext = packed.subarray(34);
const decipher = createDecipheriv("aes-256-gcm", key, iv);
decipher.setAuthTag(tag);
const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
writeFileSync(outputPath, plaintext);
