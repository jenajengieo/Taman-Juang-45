import * as THREE from 'three';

function hexToRgb(hex: number): [number, number, number] {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
}

function rgbStr(r: number, g: number, b: number, a = 1): string {
  const cr = Math.max(0, Math.min(255, Math.round(r)));
  const cg = Math.max(0, Math.min(255, Math.round(g)));
  const cb = Math.max(0, Math.min(255, Math.round(b)));
  return a >= 1 ? `rgb(${cr},${cg},${cb})` : `rgba(${cr},${cg},${cb},${a})`;
}

export interface TextureBundle {
  textures: THREE.Texture[];
  dispose: () => void;
}

export function createTextureFactory(maxAnisotropy: number) {
  const created: THREE.Texture[] = [];

  const register = <T extends THREE.Texture>(tex: T, isColor = true): T => {
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.anisotropy = Math.max(1, maxAnisotropy);
    tex.needsUpdate = true;
    created.push(tex);
    return tex;
  };

  /**
   * Checkerboard stone tile texture (used for central plaza and monument terracotta floor).
   */
  const createCheckerTexture = (
    c1Hex: number,
    c2Hex: number,
    repeatX: number,
    repeatY: number,
    groutHex = 0x454144,
  ): THREE.CanvasTexture => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const [r1, g1, b1] = hexToRgb(c1Hex);
    const [r2, g2, b2] = hexToRgb(c2Hex);
    const half = size / 2;

    const drawTile = (ox: number, oy: number, r: number, g: number, b: number) => {
      ctx.fillStyle = rgbStr(r, g, b);
      ctx.fillRect(ox, oy, half, half);
      // subtle mineral speckle
      for (let i = 0; i < 180; i++) {
        const px = ox + ((i * 73 + ox * 3) % half);
        const py = oy + ((i * 41 + oy * 5) % half);
        const d = (i % 3 === 0 ? 10 : -9) + ((i * 7) % 5);
        ctx.fillStyle = rgbStr(r + d, g + d, b + d, 0.22);
        ctx.fillRect(px, py, 2, 2);
      }
      // crisp grout edge
      ctx.strokeStyle = rgbStr(...hexToRgb(groutHex), 0.35);
      ctx.lineWidth = 3;
      ctx.strokeRect(ox + 1.5, oy + 1.5, half - 3, half - 3);
    };

    drawTile(0, 0, r1, g1, b1);
    drawTile(half, 0, r2, g2, b2);
    drawTile(0, half, r2, g2, b2);
    drawTile(half, half, r1, g1, b1);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX * 0.5, repeatY * 0.5);
    return register(tex, true);
  };

  /**
   * Brick paver texture matching Blender's ShaderNodeTexBrick.
   */
  const createBrickTexture = (
    c1Hex: number,
    c2Hex: number,
    repeatX: number,
    repeatY: number,
    mortarHex = 0x3a3a3e,
  ): THREE.CanvasTexture => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = rgbStr(...hexToRgb(mortarHex));
    ctx.fillRect(0, 0, size, size);

    const [r1, g1, b1] = hexToRgb(c1Hex);
    const [r2, g2, b2] = hexToRgb(c2Hex);
    const rows = 4;
    const cols = 2;
    const bh = size / rows;
    const bw = size / cols;
    const gap = 4;

    for (let row = 0; row < rows; row++) {
      const offset = row % 2 === 0 ? 0 : bw / 2;
      for (let col = -1; col <= cols; col++) {
        const x = col * bw + offset;
        const y = row * bh;
        const t = ((row * 3 + col * 5) & 3) / 3;
        const r = r1 + (r2 - r1) * t;
        const g = g1 + (g2 - g1) * t;
        const b = b1 + (b2 - b1) * t;
        ctx.fillStyle = rgbStr(r, g, b);
        ctx.fillRect(x + gap / 2, y + gap / 2, bw - gap, bh - gap);

        // subtle surface grain
        for (let i = 0; i < 40; i++) {
          const px = x + gap + ((i * 53 + row * 19) % Math.max(1, bw - gap * 2));
          const py = y + gap + ((i * 29 + col * 11) % Math.max(1, bh - gap * 2));
          ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
          ctx.fillRect(px, py, 3, 2);
        }
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX * 0.5, repeatY * 0.5);
    return register(tex, true);
  };

  /**
   * Subtle lawn grass grain texture for natural ground richness.
   */
  const createGrassTexture = (baseHex: number, repeatX: number, repeatY: number): THREE.CanvasTexture => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const [r, g, b] = hexToRgb(baseHex);
    ctx.fillStyle = rgbStr(r, g, b);
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 2400; i++) {
      const x = (i * 97 + ((i * i) % 31)) % size;
      const y = (i * 53 + ((i * 13) % 29)) % size;
      const d = ((i * 17) % 26) - 13;
      ctx.fillStyle = rgbStr(r + d * 0.7, g + d * 1.1, b + d * 0.5, 0.35);
      ctx.fillRect(x, y, 2, 4);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    return register(tex, true);
  };

  /**
   * Asphalt texture for the street.
   */
  const createAsphaltTexture = (repeatX: number, repeatY: number): THREE.CanvasTexture => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#3a3c41';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 3600; i++) {
      const x = (i * 71 + ((i * 11) % 17)) % size;
      const y = (i * 131 + ((i * 7) % 19)) % size;
      const shade = 48 + ((i * 23) % 30);
      ctx.fillStyle = rgbStr(shade, shade + 1, shade + 3, 0.38);
      ctx.fillRect(x, y, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    return register(tex, true);
  };

  /**
   * Engraved gold nameplate texture on Ir. Soekarno's pedestal.
   */
  const createNameplateTexture = (): THREE.CanvasTexture => {
    const w = 512;
    const h = 320;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#d8b65c');
    grad.addColorStop(0.5, '#c29c42');
    grad.addColorStop(1, '#9d7928');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // inner engraved border
    ctx.strokeStyle = '#4e3911';
    ctx.lineWidth = 8;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.strokeStyle = '#f2da8a';
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 26, w - 52, h - 52);

    ctx.fillStyle = '#2d1e07';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 46px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Ir. SOEKARNO', w / 2, h * 0.36);

    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('PROKLAMATOR', w / 2, h * 0.57);
    ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('REPUBLIK INDONESIA', w / 2, h * 0.71);

    // decorative corner rivets
    for (const [rx, ry] of [
      [40, 40],
      [w - 40, 40],
      [40, h - 40],
      [w - 40, h - 40],
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#5c4314';
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    return register(tex, true);
  };

  /**
   * Red relief panel on front of statue pedestal.
   */
  const createReliefTexture = (): THREE.CanvasTexture => {
    const w = 512;
    const h = 340;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#b93230';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#e5a957';
    ctx.lineWidth = 6;
    ctx.strokeRect(16, 16, w - 32, h - 32);

    // Stylized rising sun & bamboo emblem relief
    ctx.save();
    ctx.translate(w / 2, h * 0.56);
    for (let i = -4; i <= 4; i++) {
      ctx.save();
      ctx.rotate(i * 0.28);
      ctx.fillStyle = 'rgba(235, 192, 110, 0.35)';
      ctx.fillRect(-5, -100, 10, 88);
      ctx.restore();
    }
    ctx.fillStyle = '#e5b864';
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#f8e6be';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('1945', w / 2, h * 0.84);

    const tex = new THREE.CanvasTexture(canvas);
    return register(tex, true);
  };

  /**
   * Signboard on the green-yellow entrance gate.
   */
  const createGateSignTexture = (): THREE.CanvasTexture => {
    const w = 512;
    const h = 192;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#15231b';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#e7b73a';
    ctx.lineWidth = 6;
    ctx.strokeRect(12, 12, w - 24, h - 24);

    ctx.fillStyle = '#f4f4f0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('SELAMAT DATANG', w / 2, h * 0.4);
    ctx.fillStyle = '#e7b73a';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('TAMAN MONUMEN JUANG 45', w / 2, h * 0.69);

    const tex = new THREE.CanvasTexture(canvas);
    return register(tex, true);
  };

  /**
   * Subtle bamboo node bump/albedo stripes.
   */
  const createBambooTexture = (baseHex = 0x4d7a3a): THREE.CanvasTexture => {
    const w = 128;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const [r, g, b] = hexToRgb(baseHex);
    ctx.fillStyle = rgbStr(r, g, b);
    ctx.fillRect(0, 0, w, h);

    // vertical fibers
    for (let x = 0; x < w; x += 2) {
      const d = ((x * 13) % 16) - 8;
      ctx.fillStyle = rgbStr(r + d, g + d, b + d * 0.7, 0.35);
      ctx.fillRect(x, 0, 2, h);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return register(tex, true);
  };

  /**
   * Soft radial contact shadow decal.
   */
  const createContactShadowTexture = (): THREE.CanvasTexture => {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.5);
    grad.addColorStop(0, 'rgba(10, 14, 20, 0.55)');
    grad.addColorStop(0.55, 'rgba(10, 14, 20, 0.22)');
    grad.addColorStop(1, 'rgba(10, 14, 20, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    return register(tex, true);
  };

  /**
   * Sky equirectangular vertical gradient texture for Day, Sunset, and Night presets.
   */
  const createSkyTexture = (top: string, mid: string, horizon: string, stars = false): THREE.CanvasTexture => {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, top);
    grad.addColorStop(0.42, mid);
    grad.addColorStop(0.52, horizon);
    grad.addColorStop(1, horizon);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (stars) {
      for (let i = 0; i < 160; i++) {
        const x = (i * 193 + (i * i) % 37) % w;
        const y = (i * 71 + (i * 19) % 41) % (h * 0.44);
        const r = i % 9 === 0 ? 1.5 : 0.9;
        ctx.fillStyle = `rgba(240, 246, 255, ${0.4 + ((i * 7) % 6) * 0.1})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // subtle soft sunlit clouds
      for (let i = 0; i < 14; i++) {
        const cx = ((i * 91 + 40) % w);
        const cy = 58 + ((i * 23) % 42);
        const rx = 38 + (i % 4) * 18;
        const ry = 10 + (i % 3) * 4;
        const cgrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
        cgrad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
        cgrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = cgrad;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, ry / rx);
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    return register(tex, true);
  };

  return {
    createCheckerTexture,
    createBrickTexture,
    createGrassTexture,
    createAsphaltTexture,
    createNameplateTexture,
    createReliefTexture,
    createGateSignTexture,
    createBambooTexture,
    createContactShadowTexture,
    createSkyTexture,
    dispose: () => {
      for (const tex of created) tex.dispose();
      created.length = 0;
    },
  };
}
