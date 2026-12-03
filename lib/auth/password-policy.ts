export const MIN_PASSWORD_LENGTH = 8;

export function assertPasswordMeetsPolicy(password: string): void {
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error("Password must be at least 8 characters");
  }
}