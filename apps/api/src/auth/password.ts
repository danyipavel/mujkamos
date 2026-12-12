import { hash, verify, Algorithm } from "@node-rs/argon2";

/** Argon2id s parametry podle OWASP (m = 64 MiB, t = 3, p = 1). */
const options = { algorithm: Algorithm.Argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 };

export const hashPassword = (password: string) => hash(password, options);
export const verifyPassword = ({ hash: digest, password }: { hash: string; password: string }) => verify(digest, password);
