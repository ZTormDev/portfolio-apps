/** Paint straight from the can: the colours of mid-century mobiles. */
export const PAINT = ["#e0301e", "#1c4fa1", "#f4b400", "#17171a", "#f7f6f2", "#f07f1a", "#3f8f5b", "#8fb7d6"];
export const linear = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const x = v / 255;
    return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
};
