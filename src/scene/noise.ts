// Deterministic seeded 2D & 3D Gradient Perlin Noise + multi-octave fBM

export class PerlinNoise {
  private perm: Uint8Array;

  constructor(seed = 1337) {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    let s = seed >>> 0;
    for (let i = 255; i > 0; i--) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const j = s % (i + 1);
      const tmp = p[i];
      p[i] = p[j];
      p[j] = tmp;
    }
    this.perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255];
    }
  }

  private static fade(t: number): number {
    return t * t * t * (t * (t * 6 - 15) + 10);
  }

  private static lerp(a: number, b: number, t: number): number {
    return a + t * (b - a);
  }

  private static grad2(hash: number, x: number, y: number): number {
    const h = hash & 7;
    const u = h < 4 ? x : y;
    const v = h < 4 ? y : x;
    return ((h & 1) !== 0 ? -u : u) + ((h & 2) !== 0 ? -2 * v : 2 * v);
  }

  private static grad3(hash: number, x: number, y: number, z: number): number {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }

  public noise2D(x: number, y: number): number {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = PerlinNoise.fade(xf);
    const v = PerlinNoise.fade(yf);

    const aa = this.perm[this.perm[X] + Y];
    const ab = this.perm[this.perm[X] + Y + 1];
    const ba = this.perm[this.perm[X + 1] + Y];
    const bb = this.perm[this.perm[X + 1] + Y + 1];

    const x1 = PerlinNoise.lerp(
      PerlinNoise.grad2(aa, xf, yf),
      PerlinNoise.grad2(ba, xf - 1, yf),
      u,
    );
    const x2 = PerlinNoise.lerp(
      PerlinNoise.grad2(ab, xf, yf - 1),
      PerlinNoise.grad2(bb, xf - 1, yf - 1),
      u,
    );
    return PerlinNoise.lerp(x1, x2, v) * 0.5 + 0.5;
  }

  public noise3D(x: number, y: number, z: number): number {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const zf = z - Math.floor(z);
    const u = PerlinNoise.fade(xf);
    const v = PerlinNoise.fade(yf);
    const w = PerlinNoise.fade(zf);

    const A = this.perm[X] + Y;
    const AA = this.perm[A] + Z;
    const AB = this.perm[A + 1] + Z;
    const B = this.perm[X + 1] + Y;
    const BA = this.perm[B] + Z;
    const BB = this.perm[B + 1] + Z;

    return (
      PerlinNoise.lerp(
        PerlinNoise.lerp(
          PerlinNoise.lerp(
            PerlinNoise.grad3(this.perm[AA], xf, yf, zf),
            PerlinNoise.grad3(this.perm[BA], xf - 1, yf, zf),
            u,
          ),
          PerlinNoise.lerp(
            PerlinNoise.grad3(this.perm[AB], xf, yf - 1, zf),
            PerlinNoise.grad3(this.perm[BB], xf - 1, yf - 1, zf),
            u,
          ),
          v,
        ),
        PerlinNoise.lerp(
          PerlinNoise.lerp(
            PerlinNoise.grad3(this.perm[AA + 1], xf, yf, zf - 1),
            PerlinNoise.grad3(this.perm[BA + 1], xf - 1, yf, zf - 1),
            u,
          ),
          PerlinNoise.lerp(
            PerlinNoise.grad3(this.perm[AB + 1], xf, yf - 1, zf - 1),
            PerlinNoise.grad3(this.perm[BB + 1], xf - 1, yf - 1, zf - 1),
            u,
          ),
          v,
        ),
        w,
      ) *
        0.5 +
      0.5
    );
  }

  public fbm2D(x: number, y: number, octaves = 4, lacunarity = 2.0, gain = 0.5): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      sum += amp * this.noise2D(x * freq, y * freq);
      norm += amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return norm > 0 ? sum / norm : 0.5;
  }

  public ridged2D(x: number, y: number, octaves = 4): number {
    let sum = 0;
    let amp = 0.5;
    let freq = 1.0;
    let norm = 0;
    for (let i = 0; i < octaves; i++) {
      const n = this.noise2D(x * freq, y * freq);
      const r = 1.0 - Math.abs(n * 2.0 - 1.0);
      sum += amp * r * r;
      norm += amp;
      freq *= 2.05;
      amp *= 0.5;
    }
    return norm > 0 ? sum / norm : 0;
  }
}

export const worldNoise = new PerlinNoise(2026);
