import bcrypt from "bcryptjs";

const COST = 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** Used when no user matches, so timing does not reveal which emails exist. */
export const DUMMY_HASH = "$2a$12$CwTycUXWue0Thq9StjUM0uJ8.G8Z7B0bP5rjXh0jWf5sCqR7wC9Ny";
