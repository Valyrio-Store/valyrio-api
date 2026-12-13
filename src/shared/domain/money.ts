/** Rounds to cents. All money in the API goes through this to avoid float noise. */
export const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;
