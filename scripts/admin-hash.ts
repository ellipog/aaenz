// Prints an ADMIN_PASSWORD_HASH for the password in the file given: bun scripts/admin-hash.ts <file>
import { randomBytes, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("usage: bun scripts/admin-hash.ts <file holding the password>");
  process.exit(1);
}
const password = readFileSync(file, "utf8").replace(/\r?\n$/, "");
if (password.length < 12) {
  console.error("use at least 12 characters");
  process.exit(1);
}
const salt = randomBytes(16);
console.log(`scrypt:${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`);
