/* The opening: one roll of receipt paper unrolls a year across the desk while the
   view rises until you look straight down, which is how every lesson looks. Then
   the strip parts into its pieces.

   Loaded on its own, after the headline, and only on Home. Every figure and name
   is handed in; nothing about a company is written here. */
import {
  CanvasTexture, CircleGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, NoToneMapping, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene,
  ShadowMaterial, SRGBColorSpace, Vector3, WebGLRenderer,
} from "three";

export type RollPiece = { name: string; value: string; amount: number; kept?: boolean };
export type RollYear = {
  company: string;
  year: string;
  label: string;
  value: string;
  /** In the order they lie on the strip. The piece that is kept comes last. */
  pieces: RollPiece[];
  /** Amounts printed on the desk above the strip: one line each. */
  ruler: Array<{ amount: number; label: string }>;
};

export type RollControls = {
  /** Where the page is scrolled to, 0 to 1. */
  progress: () => number;
  onProgress: (progress: number) => void;
  onLost: () => void;
  /** How far down the words over the paper reach, so a phone's strip starts below them. */
  wordsEnd: () => number;
};

/** three.js comes without types; its objects stay inside this file. */
type Drawn = any;

const LENGTH = 14.4;
const WIDTH = 2.3;
const HEAD = 3.1;
const CORE = 0.17;
const FULL = 1.12;
const START = 0.95;
const INK = "#23262f";
const RAIL = 0.24;

const clamp = (x: number, low = 0, high = 1) => Math.min(high, Math.max(low, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (from: number, to: number, x: number) => {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** The real family names next/font made for these variables, loaded before anything is drawn.
    Only the first of each: the fallbacks are fonts like Arial, which Android and Linux don't have, and asking
    for one that is missing is an error. A font that fails to load is no reason to give up the drawing either. */
async function loadFonts() {
  const style = getComputedStyle(document.documentElement);
  const family = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const fonts = { display: family("--c-display", "serif"), body: family("--c-body", "sans-serif"), number: family("--c-num", "monospace") };
  const own = (families: string) => families.split(",")[0];
  await Promise.allSettled(
    [`600 40px ${own(fonts.display)}`, `400 40px ${own(fonts.body)}`, `500 40px ${own(fonts.number)}`, `700 40px ${own(fonts.number)}`].map((font) => document.fonts.load(font)),
  );
  return fonts;
}

const context = (canvas: HTMLCanvasElement) => {
  const found = canvas.getContext("2d");
  if (!found) throw new Error("No 2D canvas");
  return found;
};

function sheet(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { canvas, pen: context(canvas) };
}

export async function unrollYear(canvas: HTMLCanvasElement, box: HTMLElement, year: RollYear, controls: RollControls) {
  const fonts = await loadFonts();
  const total = year.pieces.reduce((sum, piece) => sum + piece.amount, 0);
  const scale = LENGTH / total;
  const square = year.ruler[1].amount * scale;

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = NoToneMapping;

  const texture = (source: HTMLCanvasElement) => {
    const made = new CanvasTexture(source);
    made.colorSpace = SRGBColorSpace;
    made.anisotropy = 16;
    return made;
  };

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 0.1, 200);
  const sky = new HemisphereLight(0xffffff, 0xf3f0e6, 1.72);
  const sun = new DirectionalLight(0xffffff, 1.9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -8, near: 1, far: 40 });
  scene.add(sky, sun, sun.target);

  const floor = new Mesh(new PlaneGeometry(120, 80), new ShadowMaterial({ opacity: 0.3 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // The lines on the mat: a bright one at every amount on the ruler.
  {
    const { canvas: tile, pen } = sheet(1000, 1000);
    for (let i = 0; i < 5; i += 1) {
      pen.fillStyle = i ? "rgba(255,255,255,.085)" : "rgba(255,255,255,.24)";
      pen.fillRect(i * 200, 0, i ? 3 : 5, 1000);
      pen.fillRect(0, i * 200, 1000, i ? 3 : 5);
    }
    const lines = texture(tile);
    lines.wrapS = lines.wrapT = RepeatWrapping;
    lines.repeat.set(26, 18);
    const grid = new Mesh(new PlaneGeometry(square * 26, square * 18), new MeshBasicMaterial({ map: lines, transparent: true, depthWrite: false }));
    grid.rotation.x = -Math.PI / 2;
    grid.position.set(square * 3, 0.002, WIDTH / 2);
    scene.add(grid);
  }

  let tall = false;
  let paper: Drawn[] = [];
  let printed: Drawn = null;
  let words: Drawn = null;
  const strip = new Group();
  scene.add(strip);

  /** Everything printed on the strip. On a phone the pieces get their words beside them instead. */
  function print() {
    const width = Math.min(renderer.capabilities.maxTextureSize, tall ? 4096 : 8192);
    const length = HEAD + LENGTH;
    const { canvas: page, pen } = sheet(width, Math.round((width * WIDTH) / length));
    const height = page.height;
    const u = width / length;
    pen.fillStyle = "#fdfcf6";
    pen.beginPath();
    const z = 0.055 * u;
    const teeth = Math.round(height / (2 * z));
    pen.moveTo(z, 0);
    for (let i = 0; i <= teeth; i += 1) {
      pen.lineTo(z, (i * height) / teeth);
      if (i < teeth) pen.lineTo(0, ((i + 0.5) * height) / teeth);
    }
    for (let i = teeth; i >= 0; i -= 1) {
      pen.lineTo(width - z, (i * height) / teeth);
      if (i) pen.lineTo(width, ((i - 0.5) * height) / teeth);
    }
    pen.closePath();
    pen.fill();

    pen.textBaseline = "alphabetic";
    pen.letterSpacing = "-0.03em";
    const text = (said: string, x: number, y: number, size: number, weight = 500, font = fonts.number, colour = INK) => {
      pen.font = `${weight} ${size * u}px ${font}`;
      pen.fillStyle = colour;
      pen.fillText(said, x * u, y * u);
    };
    text(year.company, 0.34, 0.62, 0.4, 600, fonts.display);
    text(year.year, 0.35, 0.93, 0.2, 400, fonts.body, "#5a6270");
    text(year.label, 0.35, 1.44, 0.2);
    text(year.value, 0.32, 1.94, 0.5, 700);

    pen.setLineDash([0.09 * u, 0.07 * u]);
    pen.strokeStyle = "#8b8d92";
    pen.lineWidth = 0.014 * u;
    const line = (x: number) => {
      pen.beginPath();
      pen.moveTo(x * u, 0);
      pen.lineTo(x * u, height);
      pen.stroke();
    };
    let x = HEAD;
    line(x);
    for (const piece of year.pieces) {
      const wide = piece.amount * scale;
      if (!tall && wide >= 1.7) {
        const left = x + 0.24;
        text(piece.name, left, 0.98, 0.22);
        pen.font = `700 ${0.44 * u}px ${fonts.number}`;
        if (piece.kept) {
          pen.fillStyle = "#ffe45a";
          pen.fillRect((left - 0.06) * u, 1.1 * u, pen.measureText(piece.value).width + 0.12 * u, 0.5 * u);
        }
        text(piece.value, left, 1.5, 0.44, 700);
      } else if (!tall && wide >= 0.4) {
        // Too narrow to read across: turned a quarter.
        pen.save();
        pen.translate((x + wide / 2 + 0.09) * u, (WIDTH - 0.24) * u);
        pen.rotate(-Math.PI / 2);
        text(piece.name, 0, 0, 0.24);
        const after = pen.measureText(`${piece.name} `).width / u;
        text(piece.value, Math.max(0.62, after), 0, 0.3, 700);
        pen.restore();
      }
      x += wide;
      if (piece !== year.pieces.at(-1)) line(x);
    }
    return texture(page);
  }

  // One sheet per piece, so the cuts can really part.
  const cuts = [0, HEAD];
  for (const piece of year.pieces) cuts.push(cuts[cuts.length - 1] + piece.amount * scale);

  /** The amounts along the desk; on a phone, the words beside the strip. */
  function writeOnDesk() {
    let made: { canvas: HTMLCanvasElement; width: number; height: number };
    if (tall) {
      const wide = 6.4;
      const u = 1024 / wide;
      const { canvas: page, pen } = sheet(1024, Math.round(LENGTH * u));
      pen.textBaseline = "middle";
      let x = 0;
      for (const piece of year.pieces) {
        const w = piece.amount * scale;
        const y = (x + w / 2) * u;
        pen.fillStyle = "#fff";
        if (w < 1.1) {
          pen.font = `700 ${0.58 * u}px ${fonts.number}`;
          pen.letterSpacing = "-0.04em";
          pen.fillText(piece.value, 0, y);
          const after = pen.measureText(`${piece.value} `).width;
          pen.letterSpacing = "0px";
          pen.font = `400 ${0.44 * u}px ${fonts.body}`;
          pen.fillText(piece.name, after, y + 0.03 * u);
        } else {
          pen.font = `400 ${0.44 * u}px ${fonts.body}`;
          pen.letterSpacing = "0px";
          pen.fillText(piece.name, 0, y - 0.38 * u);
          pen.font = `700 ${0.66 * u}px ${fonts.number}`;
          pen.letterSpacing = "-0.04em";
          if (piece.kept) {
            pen.fillStyle = "#ffe45a";
            pen.fillRect(-0.02 * u, y - 0.02 * u, pen.measureText(piece.value).width + 0.12 * u, 0.74 * u);
            pen.fillStyle = INK;
          }
          pen.fillText(piece.value, 0.05 * u, y + 0.37 * u);
        }
        x += w;
      }
      made = { canvas: page, width: wide, height: LENGTH };
    } else {
      const wide = (year.ruler.length + 0.4) * square;
      const u = 4096 / wide;
      const { canvas: page, pen } = sheet(4096, 128);
      pen.fillStyle = "rgba(255,255,255,.88)";
      pen.font = `500 ${0.24 * u}px ${fonts.number}`;
      pen.textAlign = "center";
      year.ruler.forEach((mark, i) => pen.fillText(mark.label, (i + 0.2) * square * u, 92));
      made = { canvas: page, width: wide, height: (wide * 128) / 4096 };
    }
    const mesh = new Mesh(new PlaneGeometry(made.width, made.height), new MeshBasicMaterial({ map: texture(made.canvas), transparent: true, depthWrite: false }));
    if (tall) {
      mesh.setRotationFromMatrix(new Matrix4().makeBasis(new Vector3(0, 0, -1), new Vector3(-1, 0, 0), new Vector3(0, 1, 0)));
      mesh.position.set(LENGTH / 2, 0.004, -WIDTH / 2 - 0.32 - made.width / 2);
    } else {
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(made.width / 2 - 0.2 * square, 0.004, -WIDTH / 2 - 0.26);
    }
    return mesh;
  }

  function build() {
    for (const mesh of paper) {
      strip.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    printed?.dispose();
    printed = print();
    paper = cuts.slice(0, -1).map((from, i) => {
      const to = cuts[i + 1];
      const columns = Math.max(4, Math.round((to - from) * 14));
      const mesh = new Mesh(new PlaneGeometry(1, 1, columns, 6), new MeshStandardMaterial({ map: printed, roughness: 0.95, side: DoubleSide, alphaTest: 0.5 }));
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.userData = { from, to, columns };
      strip.add(mesh);
      return mesh;
    });
    if (words) {
      scene.remove(words);
      words.geometry.dispose();
      words.material.map.dispose();
      words.material.dispose();
    }
    words = writeOnDesk();
    scene.add(words);
  }

  const roll = new Group();
  const wound = new Mesh(new CylinderGeometry(1, 1, WIDTH * 0.998, 96, 1, true), new MeshStandardMaterial({ color: 0xfaf7ee, roughness: 0.95 }));
  wound.rotation.x = Math.PI / 2;
  wound.castShadow = wound.receiveShadow = true;
  roll.add(wound);
  const { canvas: ends, pen: rings } = sheet(1024, 1024);
  rings.fillStyle = "#f7f4ec";
  rings.fillRect(0, 0, 1024, 1024);
  for (let r = 512; r > 0; r -= 2.1) {
    rings.strokeStyle = `rgba(80,74,60,${0.07 + 0.13 * Math.abs((Math.sin(r * 12.9898) * 43758) % 1)})`;
    rings.beginPath();
    rings.arc(512, 512, r, 0, 7);
    rings.stroke();
  }
  const ringed = texture(ends);
  const sides = [1, -1].map((side) => {
    const mesh = new Mesh(new CircleGeometry(1, 96), new MeshStandardMaterial({ map: ringed, roughness: 1 }));
    if (side < 0) mesh.rotation.y = Math.PI;
    mesh.position.z = side * WIDTH * 0.499;
    mesh.castShadow = true;
    roll.add(mesh);
    return mesh;
  });
  for (const [radius, width, color] of [[0.92, 1.004, 0x2f3542], [0.66, 1.01, 0x12151c]]) {
    const mesh = new Mesh(new CylinderGeometry(CORE * radius, CORE * radius, WIDTH * width, 48), new MeshStandardMaterial({ color, roughness: 1 }));
    mesh.rotation.x = Math.PI / 2;
    roll.add(mesh);
  }
  scene.add(roll);

  let w = 0;
  let h = 0;
  let shown = controls.progress();
  let turned = 0;
  let unrolled = 0;
  let wordsEnd = 0;

  function draw() {
    const p = shown;
    const t = clamp(p / 0.7);
    const out = mix(START, LENGTH, t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
    const rest = 1 - out / LENGTH;
    const radius = Math.sqrt(CORE * CORE + (FULL * FULL - CORE * CORE) * rest);
    const above = smooth(0.03, 0.7, p);
    const apart = smooth(0.74, 0.95, p);
    const rolling = rest > 0.002;

    turned -= (out - unrolled) / radius;
    unrolled = out;
    roll.visible = rolling;
    roll.position.set(out, radius, 0);
    wound.scale.set(radius * 0.998, 1, radius * 0.998);
    sides.forEach((mesh, i) => {
      mesh.scale.set(radius, radius, 1);
      mesh.rotation.z = (i ? -1 : 1) * turned;
    });

    paper.forEach((mesh, i) => {
      const { from, to, columns } = mesh.userData;
      const start = from - HEAD;
      const end = Math.min(to - HEAD, out);
      mesh.visible = end > start + 1e-4;
      if (!mesh.visible) return;
      const position = mesh.geometry.attributes.position;
      const uv = mesh.geometry.attributes.uv;
      for (let row = 0; row <= 6; row += 1) {
        for (let column = 0; column <= columns; column += 1) {
          const at = row * (columns + 1) + column;
          const x = mix(start, end, column / columns);
          const z = (row / 6 - 0.5) * WIDTH;
          const curl = Math.max(0, 1 - (x + HEAD) / 1.1);
          const lift = rolling ? Math.max(0, 1 - (out - x) / 0.5) : 0;
          position.setXYZ(at, x, 0.03 + curl * curl * 0.34 * (1 - above * 0.75) + lift * lift * 0.035 + Math.sin(x * 1.7 + z * 0.8) * 0.012 * (1 - above), z);
          uv.setXY(at, (x + HEAD) / (HEAD + LENGTH), 1 - row / 6);
        }
      }
      position.needsUpdate = uv.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      const cut = i > 0 && i < paper.length - 1;
      mesh.position.set(0, cut ? 0.05 * apart : 0, cut ? apart * (tall ? 0.42 : WIDTH * 1.12) : i === 0 && tall ? smooth(0.4, 1, above) * 9 : 0);
      mesh.rotation.y = cut ? apart * [-0.012, 0.016, -0.02][(i - 1) % 3] : 0;
    });

    // From beside the roll to straight above the desk.
    const half = Math.tan((30 * Math.PI) / 360);
    const top = Math.max(150, wordsEnd + 16);
    const foot = 34 + (tall ? 60 : 0);
    const unit = (h - top - foot) / LENGTH;
    const far = tall ? h / unit / 2 / half : Math.max((LENGTH + HEAD + 1.1) / 2 / (half * camera.aspect), 7.4 / 2 / half);
    const height = mix(tall ? 0.72 : 0.6, Math.PI / 2 - 0.0001, above);
    const around = mix(-0.34, tall ? Math.PI / 2 : 0, above);
    const distance = mix(tall ? 17 : 13.2, far, above);
    const x = mix(tall ? -0.75 : -0.45, tall ? (h / 2 - top) / unit : (LENGTH - HEAD) / 2, above);
    const z = mix(0, tall ? (-0.2 * w) / unit : apart * 1.2 - 0.2, above);
    const y = mix(0.75, 0, above);
    camera.position.set(x + distance * Math.sin(around) * Math.cos(height), y + distance * Math.sin(height), z + distance * Math.cos(around) * Math.cos(height));
    camera.up.set(-Math.sin(around) * Math.sin(height), Math.cos(height), -Math.cos(around) * Math.sin(height));
    camera.lookAt(x, y, z);
    camera.setViewOffset(w, h, tall ? 0 : mix(-0.235, 0, above) * w, (tall ? mix(h < 740 ? -0.238 : -0.2, 0, above) : mix(0, -0.1, above)) * h, w, h);
    camera.updateProjectionMatrix();

    const light = document.documentElement.dataset.theme === "dark" ? 0.8 : 1;
    sky.intensity = 1.72 * light;
    sun.intensity = 1.9 * light;
    sun.position.set(x - 4, 10, z + 6.5);
    sun.target.position.set(x + 1, 0, z);
    if (words) words.material.opacity = smooth(0.35, 0.65, p);
    renderer.render(scene, camera);
    controls.onProgress(p);
  }

  // Drawn when the page has scrolled, until the paper has caught up; never in between.
  let frame = 0;
  let visible = true;
  const follow = () => {
    frame = 0;
    const target = controls.progress();
    const ahead = target - shown;
    shown = Math.abs(ahead) < 4e-4 ? target : shown + ahead * RAIL;
    draw();
    if (shown !== target) ask();
  };
  const ask = () => {
    if (!frame && visible) frame = requestAnimationFrame(follow);
  };

  const size = () => {
    const width = box.clientWidth;
    const height = box.clientHeight;
    if (!width || !height || (width === w && height === h)) return;
    w = width;
    h = height;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    wordsEnd = controls.wordsEnd();
    const nowTall = w / h < 0.8;
    if (nowTall !== tall || !paper.length) {
      tall = nowTall;
      build();
    }
    draw();
  };

  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    ask();
  });
  const resized = new ResizeObserver(size);
  const themed = new MutationObserver(ask);
  const lost = (event: Event) => {
    event.preventDefault();
    controls.onLost();
  };
  canvas.addEventListener("webglcontextlost", lost);
  addEventListener("scroll", ask, { passive: true });
  size();
  seen.observe(box);
  resized.observe(box);
  themed.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

  return () => {
    cancelAnimationFrame(frame);
    canvas.removeEventListener("webglcontextlost", lost);
    removeEventListener("scroll", ask);
    seen.disconnect();
    resized.disconnect();
    themed.disconnect();
    renderer.dispose();
    renderer.forceContextLoss();
  };
}
