const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i;
});
// RGB/RGBA PNG with stored DEFLATE blocks. No browser canvas or Node globals on mobile.
export function png(w: number, h: number, raw: Uint8Array, alpha = false) {
  const data = new Uint8Array(
    63 + raw.length + 5 * Math.ceil(raw.length / 65535),
  );
  data.set([137, 80, 78, 71, 13, 10, 26, 10]);
  let pos = 8;
  const word = (n: number) => {
    data[pos++] = n >>> 24;
    data[pos++] = n >>> 16;
    data[pos++] = n >>> 8;
    data[pos++] = n;
  };
  function chunk(name: string, write: () => void) {
    const start = pos + 4;
    pos = start;
    for (let i = 0; i < 4; i++) data[pos++] = name.charCodeAt(i);
    write();
    let crc = -1;
    for (let i = start; i < pos; i++)
      crc = (crc >>> 8) ^ crcTable[(crc ^ data[i]) & 255];
    const end = pos;
    pos = start - 4;
    word(end - start - 4);
    pos = end;
    word(~crc);
  }
  chunk("IHDR", () => {
    word(w);
    word(h);
    data.set([8, alpha ? 6 : 2, 0, 0, 0], pos);
    pos += 5;
  });
  chunk("IDAT", () => {
    data[pos++] = 120;
    data[pos++] = 1;
    let a = 1,
      b = 0;
    for (let start = 0; start < raw.length; start += 65535) {
      const end = Math.min(raw.length, start + 65535);
      const n = end - start;
      data[pos++] = +(end === raw.length);
      data[pos++] = n;
      data[pos++] = n >>> 8;
      data[pos++] = ~n;
      data[pos++] = ~n >>> 8;
      data.set(raw.subarray(start, end), pos);
      pos += n;
      // Even at 65535 bytes the Adler sums fit exactly in a JS number.
      for (let i = start; i < end; i++) {
        a += raw[i];
        b += a;
      }
      a %= 65521;
      b %= 65521;
    }
    word((b << 16) | a);
  });
  chunk("IEND", () => {});
  return encode(data);
}

const alphabet =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const pairs = Array.from(
  { length: 4096 },
  (_, i) => alphabet[i >>> 6] + alphabet[i & 63],
);
function encode(data: Uint8Array) {
  const blocks = ["data:image/png;base64,"];
  // Bound the temporary array even for large frames, without relying on btoa.
  const buffer: string[] = [];
  let i = 0;
  while (i + 2 < data.length) {
    const end = Math.min(i + 3 * 2048, data.length - 2);
    buffer.length = 0;
    for (; i < end; i += 3) {
      const n = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
      buffer.push(pairs[n >>> 12], pairs[n & 4095]);
    }
    blocks.push(buffer.join(""));
  }
  if (i < data.length) {
    const n = (data[i] << 16) | (data[i + 1] << 8);
    blocks.push(
      pairs[n >>> 12],
      i + 1 < data.length ? alphabet[(n >>> 6) & 63] : "=",
      "=",
    );
  }
  return blocks.join("");
}
