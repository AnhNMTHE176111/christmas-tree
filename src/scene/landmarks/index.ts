/**
 * Background landmark ring (plan 16 §5): the LED sign + five landmarks, fixed around the tree.
 * Registry, placement, show/hide behind the tree, tier, debug isolation, dispose.
 *
 * Builders live in `./<slug>.ts`. `import.meta.glob` only returns files that exist, so a slug whose
 * builder has not been merged yet gets a grey placeholder block (and `placeholder: true` in debug).
 */
import { Group, type Object3D } from 'three';
import { loadFont, webFontCssReady } from '@/loader';
import type { BackdropContent, PerfTier } from '@/types';
import type { SharedUniforms } from '../app-scene';
import {
  checkLandmark,
  LANDMARK_FONT,
  LANDMARK_SLUGS,
  LandmarkKit,
  landmarkUniforms,
  setLandmarkTier,
  type LandmarkBuild,
  type LandmarkModule,
  type LandmarkSlug,
} from './kit';
import {
  behindness,
  faceYaw,
  LANDMARK_IDS,
  type LandmarkId,
  riseOf,
  riseReduced,
  slotPosition,
  slotRotationY,
} from './layout';
import { LED_FONT_SPEC } from './led-config';
import { createLedSign, type LedSign } from './led-sign';

const modules = import.meta.glob<LandmarkModule>(
  [
    './thang-long-capital.ts',
    './fpt-university.ts',
    './dai-hoc-cong-doan.ts',
    './tay-ho-riverview.ts',
    './homestay.ts',
  ],
  { eager: true },
);

/** Triangle budgets of plan 16 §1 (used for placeholders and as a cross-check). */
export const LANDMARK_BUDGETS: Readonly<Record<LandmarkSlug, number>> = {
  'thang-long-capital': 1900,
  'fpt-university': 2200,
  'dai-hoc-cong-doan': 1400,
  'tay-ho-riverview': 1900,
  homestay: 1200,
};

/** Fonts slower than this are not waited for: build with fallbacks, rebuild once they arrive. */
export const LANDMARK_FONT_WAIT_MS = 3000;
/** A name plate shows while its landmark is within ±24° of right behind the tree. */
export const LABEL_MIN_BEHINDNESS = Math.cos((24 * Math.PI) / 180);
/** Daylight comparison view (debug only). */
const DAYLIGHT_SELF_LIGHT = 0.95;
const DEFAULT_FOG_SCALE = landmarkUniforms.uFogScale.value;

export interface LandmarkDebugEntry {
  id: LandmarkId;
  slot: number;
  faceYaw: number;
  behindness: number;
  rise: number;
  visible: boolean;
  /** Total (high tier). */
  triangles: number;
  /** For the current tier; 0 while hidden. */
  drawnTriangles: number;
  placeholder: boolean;
  problems: string[];
  signature: readonly string[];
}

export interface IsolateOptions {
  daylight?: boolean;
}

/** Scene-level side of `isolate` (hide the tree, gifts, snow… / daylight sky), wired by world.ts. */
export interface IsolateHooks {
  hideOthers(hidden: boolean): void;
  daylight(on: boolean): void;
}

export interface Landmarks {
  /** Child of app.root; rotation.y = frontTheta. */
  group: Group;
  /** Resolves once the sign and the landmarks are built (fonts awaited ≤ 3 s). Never rejects. */
  ready: Promise<void>;
  setFrontTheta(theta: number): void;
  getFrontTheta(): number;
  /** Per frame from app.tick; no allocation. */
  update(yaw: number, time: number): void;
  setTier(tier: PerfTier): void;
  setReducedMotion(on: boolean): void;
  isolate(id: LandmarkId | null, opts?: IsolateOptions): void;
  isolated(): LandmarkId | null;
  debug(): LandmarkDebugEntry[];
  /** Slot group of a landmark (debug: screen rectangles). */
  slotObject(id: LandmarkId): Object3D;
  sign(): LedSign | null;
  dispose(): void;
}

export interface LandmarksOptions {
  tier: PerfTier;
  content: BackdropContent;
  /** recipientName: default of the sign's second line. */
  recipientName: string;
  shared: SharedUniforms;
  reducedMotion: boolean;
  hooks?: IsolateHooks;
}

interface Slot {
  id: LandmarkId;
  k: number;
  group: Group;
  build: LandmarkBuild | null;
  placeholder: boolean;
  budget: number;
  signature: readonly string[];
  problems: string[];
  behind: number;
  /** -1 = not applied yet. */
  rise: number;
}

/** The builder module of a slug, or null (missing file, or a SLUG that doesn't match the file). */
export function resolveModule(
  slug: LandmarkSlug,
  registry: Record<string, LandmarkModule> = modules,
): LandmarkModule | null {
  const mod = registry[`./${slug}.ts`];
  if (!mod) return null;
  if (mod.SLUG !== slug || typeof mod.build !== 'function') {
    console.warn(
      `[landmarks] ./${slug}.ts exports SLUG "${String(mod.SLUG)}": using a placeholder`,
    );
    return null;
  }
  return mod;
}

export function buildPlaceholder(slug: LandmarkSlug, tier: PerfTier, label: string | null) {
  return new LandmarkKit(1)
    .box(-2, 2, 0, 3, -1, 1, '#8a93a6')
    .finish(`landmark:${slug}`, { tier, label });
}

/** The sign's script font (first family of LED_FONT_FAMILY). */
export const LED_FONT_FAMILY_NAME = 'Dancing Script';

/**
 * True once a face of `family` has actually loaded. (document.fonts.check() is also true when the
 * family is unknown to the document, so it cannot tell a missing web font from a loaded one.)
 */
export function fontFaceLoaded(family: string): boolean {
  if (typeof document === 'undefined' || !document.fonts) return false;
  let loaded = false;
  document.fonts.forEach((face) => {
    if (face.status === 'loaded' && face.family.replace(/["']/g, '') === family) loaded = true;
  });
  return loaded;
}

function wait(ms: number): Promise<false> {
  return new Promise((r) => setTimeout(() => r(false), ms));
}

export function createLandmarks(opts: LandmarksOptions): Landmarks {
  const group = new Group();
  group.name = 'landmarks';
  let frontTheta = 0;
  let tier = opts.tier;
  let reduced = opts.reducedMotion;
  let isolatedId: LandmarkId | null = null;
  let daylight = false;
  let sign: LedSign | null = null;
  let disposed = false;

  const backdrop = opts.content;
  const line1 = backdrop.sign.line1;
  const line2 = backdrop.sign.line2 ?? opts.recipientName;
  const labelOf = (slug: LandmarkSlug): string | null =>
    backdrop.showLabels ? (backdrop.labels[slug] ?? null) : null;

  const slots: Slot[] = LANDMARK_IDS.map((id, k) => {
    const g = new Group();
    g.name = `landmark-slot:${id}`;
    g.position.fromArray(slotPosition(k));
    g.rotation.y = slotRotationY(k);
    g.matrixAutoUpdate = false;
    g.updateMatrix();
    group.add(g);
    return {
      id,
      k,
      group: g,
      build: null,
      placeholder: false,
      budget: id === 'led-sign' ? 0 : LANDMARK_BUDGETS[id],
      signature: [],
      problems: [],
      behind: 0,
      rise: -1,
    };
  });

  const applyUniforms = () => {
    setLandmarkTier(tier);
    landmarkUniforms.uFogScale.value = daylight ? 0 : DEFAULT_FOG_SCALE;
    if (daylight) landmarkUniforms.uSelfLight.value = DAYLIGHT_SELF_LIGHT;
  };

  /** The daylight view always shows the full geometry, whatever tier turned the bloom off. */
  const applyTier = () => {
    const geometryTier: PerfTier = daylight ? 'high' : tier;
    for (const slot of slots) slot.build?.setTier(geometryTier);
    sign?.setTier(tier);
    // build.setTier() resets the shared uniforms: re-apply the tier / daylight values on top.
    applyUniforms();
  };

  const buildAll = () => {
    for (const slot of slots) {
      if (slot.build) {
        slot.group.remove(slot.build.group);
        slot.build.dispose();
        slot.build = null;
      }
    }
    if (sign) {
      slots[0]!.group.remove(sign.points);
      sign.dispose();
      sign = null;
    }
    try {
      sign = createLedSign({ line1, line2, shared: opts.shared, tier, reducedMotion: reduced });
      slots[0]!.group.add(sign.points);
    } catch (e) {
      console.warn('[landmarks] LED sign could not be built', e);
    }
    for (const slot of slots) {
      if (slot.id === 'led-sign') continue;
      const slug = slot.id;
      const mod = resolveModule(slug);
      const label = labelOf(slug);
      let build: LandmarkBuild;
      try {
        build = mod ? mod.build({ tier, label }) : buildPlaceholder(slug, tier, label);
        if (daylight) build.setTier('high');
      } catch (e) {
        console.warn(`[landmarks] builder ${slug} failed; using a placeholder`, e);
        build = buildPlaceholder(slug, tier, label);
      }
      slot.build = build;
      slot.placeholder = !mod;
      slot.budget = mod?.TRIANGLE_BUDGET ?? LANDMARK_BUDGETS[slug];
      slot.signature = mod?.SIGNATURE ?? [];
      slot.problems = checkLandmark(build, slot.budget);
      slot.group.add(build.group);
    }
    for (const slot of slots) slot.rise = -1; // re-apply visibility / fade next frame
    applyUniforms();
  };

  const fontsReady = async (): Promise<boolean> => {
    if (typeof document === 'undefined' || !document.fonts) return true;
    const labels = LANDMARK_SLUGS.map(labelOf).join(' ');
    const family = LANDMARK_FONT.split(',')[0]!.trim();
    const deadline = performance.now() + LANDMARK_FONT_WAIT_MS;
    const attempt = async (): Promise<boolean> => {
      await webFontCssReady();
      // The Google Fonts sheet is switched from media=print to all on load: its @font-face rules
      // only reach document.fonts after a style recalc, and fonts.load() resolves [] before that.
      void getComputedStyle(document.documentElement).fontFamily;
      for (;;) {
        await Promise.all([
          loadFont(LED_FONT_SPEC, `${line1} ${line2}`),
          loadFont(`600 32px ${family}`, `${labels} ĐẠI HỌC Thăng Tây Hồ`),
        ]).catch(() => undefined);
        if (fontFaceLoaded(LED_FONT_FAMILY_NAME)) return true;
        if (performance.now() > deadline) return false;
        await wait(150);
      }
    };
    return Promise.race([attempt(), wait(LANDMARK_FONT_WAIT_MS)]);
  };

  const ready = (async () => {
    const ok = await fontsReady();
    if (disposed) return;
    buildAll();
    if (ok || typeof document === 'undefined' || !document.fonts) return;
    // Fonts arrive late (slow link): rebuild ONCE when the sign font is there (gives up after 30 s).
    const started = performance.now();
    const timer = setInterval(() => {
      const late = fontFaceLoaded(LED_FONT_FAMILY_NAME);
      if (late || disposed || performance.now() - started > 30_000) {
        clearInterval(timer);
        if (late && !disposed) buildAll();
      }
    }, 500);
  })().catch((e: unknown) => console.warn('[landmarks] build failed', e));

  const applySlot = (slot: Slot, rise: number) => {
    slot.rise = rise;
    const visible = rise > 0.001;
    slot.group.visible = visible;
    if (slot.k === 0) {
      sign?.setFade(rise);
      return;
    }
    slot.group.scale.y = visible ? rise : 1;
    slot.group.updateMatrix();
  };

  return {
    group,
    ready,
    setFrontTheta(theta) {
      frontTheta = theta;
      group.rotation.y = theta;
      for (const slot of slots) slot.rise = -1;
    },
    getFrontTheta: () => frontTheta,
    update(yaw, time) {
      for (let i = 0; i < slots.length; i++) {
        const slot = slots[i]!;
        const b = behindness(slot.k, frontTheta, yaw);
        slot.behind = b;
        let rise: number;
        if (isolatedId !== null) rise = slot.id === isolatedId ? 1 : 0;
        else rise = reduced ? riseReduced(b) : riseOf(b);
        const changed =
          slot.rise < 0 ||
          Math.abs(rise - slot.rise) > 1e-3 ||
          (rise === 0) !== (slot.rise === 0) ||
          (rise === 1) !== (slot.rise === 1);
        if (changed) applySlot(slot, rise);
        // Name plates only on the landmark facing the camera: two neighbours' plates would
        // otherwise land on the same spot of the screen (integration round, §17).
        slot.build?.setLabelVisible(isolatedId !== null || b > LABEL_MIN_BEHINDNESS);
      }
      sign?.update(time);
    },
    setTier(next) {
      tier = next;
      applyTier();
    },
    setReducedMotion(on) {
      reduced = on;
      sign?.setReducedMotion(on);
      for (const slot of slots) slot.rise = -1;
    },
    isolate(id, o = {}) {
      isolatedId = id;
      daylight = id !== null && o.daylight === true;
      opts.hooks?.hideOthers(id !== null);
      // May switch the post-fx tier (bloom off), which calls setTier() back.
      opts.hooks?.daylight(daylight);
      applyTier();
      for (const slot of slots) slot.rise = -1;
    },
    isolated: () => isolatedId,
    debug() {
      return slots.map((slot) => {
        const total = slot.id === 'led-sign' ? 0 : (slot.build?.triangles ?? 0);
        const drawn =
          tier === 'low' ? (slot.build?.coreTriangles ?? 0) : (slot.build?.triangles ?? 0);
        const visible = slot.group.visible && slot.rise > 0.001;
        return {
          id: slot.id,
          slot: slot.k,
          faceYaw: faceYaw(slot.k, frontTheta),
          behindness: slot.behind,
          rise: Math.max(0, slot.rise),
          visible,
          triangles: total,
          drawnTriangles: visible ? drawn : 0,
          placeholder: slot.placeholder,
          problems: [...slot.problems],
          signature: slot.signature,
        };
      });
    },
    slotObject: (id) => slots[LANDMARK_IDS.indexOf(id)]!.group,
    sign: () => sign,
    dispose() {
      disposed = true;
      for (const slot of slots) slot.build?.dispose();
      sign?.dispose();
      group.removeFromParent();
    },
  };
}
