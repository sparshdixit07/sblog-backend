export interface PasswordResetCandidate {
  role: string;
  is_active: boolean;
  used_at: Date | null;
  expires_at: Date;
}

export function isUsablePasswordResetToken(
  candidate: PasswordResetCandidate | null | undefined,
  now: Date = new Date(),
): candidate is PasswordResetCandidate {
  return Boolean(
    candidate &&
      candidate.role === "writer" &&
      candidate.is_active &&
      candidate.used_at === null &&
      candidate.expires_at.getTime() > now.getTime(),
  );
}
