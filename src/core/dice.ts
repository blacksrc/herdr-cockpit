/** Numbers from 0 to 1 that look random, the same ones each time. */
export function dice(seed: number): () => number {
  let at = seed;
  return () => {
    at = (at * 16_807) % 2_147_483_647;
    return at / 2_147_483_647;
  };
}
