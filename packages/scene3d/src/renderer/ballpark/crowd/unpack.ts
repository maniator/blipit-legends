/**
 * Undoes the packing in `packages/scene3d/scripts/ballpark/fans/build.py`. Numbers are stored as steps from
 * the one before, all low bytes first and then all high bytes, which gzip shrinks far better.
 */

export const inflate = async (packed: Uint8Array<ArrayBuffer>): Promise<Uint8Array> => {
  const stream = new Blob([packed]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
};

/** `items` rows of `stride` numbers, each stored as steps from the row above. */
const steps = <T extends Uint8Array | Uint16Array>(
  out: T,
  bytes: Uint8Array,
  at: number,
  items: number,
  stride: number,
): T => {
  const high = out.BYTES_PER_ELEMENT === 2 ? items * stride : 0;
  for (let column = 0, from = at; column < stride; column++) {
    let value = 0;
    for (let i = column; i < items * stride; i += stride, from++) {
      value += high ? bytes[from]! | (bytes[from + high]! << 8) : bytes[from]!;
      out[i] = value;
    }
  }
  return out;
};

export const bytesFrom = (
  bytes: Uint8Array,
  at: number,
  items: number,
  stride: number,
): Uint8Array<ArrayBuffer> => steps(new Uint8Array(items * stride), bytes, at, items, stride);

export const wordsFrom = (
  bytes: Uint8Array,
  at: number,
  items: number,
  stride: number,
): Uint16Array<ArrayBuffer> => steps(new Uint16Array(items * stride), bytes, at, items, stride);
