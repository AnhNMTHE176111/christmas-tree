import { layoutCards } from '@/cards/card-layout';
import { STORAGE_KEY } from '@/state/store';
import type { BackdropContent, PerfTier } from '@/types';
import { Color, Light, type Object3D, type Texture } from 'three';
import type { SceneHandles } from './app-scene';
import { createGround, type GroundHandle } from './ground';
import { createLandmarks, type Landmarks } from './landmarks';
import { createLights, type LightsHandle } from './lights';
import { seedFromStoredState } from './ornament-layout';
import { createOrnaments, type OrnamentsHandle } from './ornaments';
import { createPostFx, type PostFxHandle } from './postfx';
import { createSnow, type SnowHandle } from './snow';
import { createStar, type StarHandle } from './star';
import { createTree, type TreeHandle } from './tree';

export interface World {
  tree: TreeHandle;
  lights: LightsHandle;
  star: StarHandle;
  ornaments: OrnamentsHandle;
  snow: SnowHandle;
  ground: GroundHandle;
  postfx: PostFxHandle;
  /** Background ring: LED sign + 5 landmarks (plan 16). */
  landmarks: Landmarks;
}

export interface WorldOptions {
  reducedMotion: boolean;
  /** Force a perf tier (e.g. `?tier=high` for screenshots on software GL). */
  forcedTier?: PerfTier;
  /**
   * Seed of the hanging-card layout, so ornaments keep clear of the cards (plan 14). Defaults to the
   * seed persisted by the store (created before the world in main.ts). Call
   * `world.ornaments.excludeCards(cards3d.placements())` whenever the cards are re-laid out.
   */
  cardSeed?: number;
  /** Background ring content (plan 16 §5.3) and the default of the sign's second line. */
  backdrop: BackdropContent;
  recipientName: string;
}

/** Card seed the store persisted under STORAGE_KEY (null when storage is unavailable / empty). */
function storedCardSeed(): number | null {
  try {
    return seedFromStoredState(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Builds every static scene element (plan 04) and hooks their updates into the frame loop. */
export function buildWorld(app: SceneHandles, opts: WorldOptions): World {
  const ground = createGround(app.scene, app.shared, app.renderer.getPixelRatio());
  const tree = createTree(app.shared);
  const lights = createLights(app.shared);
  const star = createStar(app.shared);
  const snow = createSnow(app.shared);
  const cardSeed = opts.cardSeed ?? storedCardSeed();
  const ornaments = createOrnaments({
    renderer: app.renderer,
    shared: app.shared,
    camera: app.camera,
    cards: cardSeed === null ? undefined : layoutCards(cardSeed),
  });

  app.root.add(
    ground.object,
    tree.object,
    lights.object,
    ornaments.object,
    star.object,
    snow.object,
  );
  app.scene.add(snow.nearLayer);

  const postfx = createPostFx(app);

  // ---- Background ring (plan 16). Not pickable: layer 0 only, Picker only casts LAYER_PICKABLE.
  const daylightSky = new Color('#9fc4ee');
  let savedBackground: Color | Texture | null = null;
  let tierBeforeDaylight: PerfTier | null = null;
  const hiddenByIsolate = new Map<Object3D, boolean>();
  const landmarks = createLandmarks({
    tier: postfx.getPerfTier(),
    content: opts.backdrop,
    recipientName: opts.recipientName,
    shared: app.shared,
    reducedMotion: opts.reducedMotion,
    hooks: {
      // Debug isolation: everything but the ring (and the scene lights themselves) is hidden.
      hideOthers(hidden) {
        if (hidden && hiddenByIsolate.size === 0) {
          const hide = (o: Object3D) => {
            hiddenByIsolate.set(o, o.visible);
            o.visible = false;
          };
          for (const child of app.root.children) {
            if (child !== landmarks.group && child !== lights.object) hide(child);
          }
          for (const child of lights.object.children) if (!(child instanceof Light)) hide(child);
          hide(snow.nearLayer);
        } else if (!hidden) {
          for (const [o, visible] of hiddenByIsolate) o.visible = visible;
          hiddenByIsolate.clear();
        }
      },
      // Daylight colour check: blue sky, no bloom (the low tier turns it off).
      daylight(on) {
        if (on && tierBeforeDaylight === null) {
          savedBackground = app.scene.background as Color | Texture | null;
          app.scene.background = daylightSky;
          tierBeforeDaylight = postfx.getPerfTier();
          postfx.setTier('low');
        } else if (!on && tierBeforeDaylight !== null) {
          app.scene.background = savedBackground;
          postfx.setTier(tierBeforeDaylight);
          tierBeforeDaylight = null;
        }
      },
    },
  });
  app.root.add(landmarks.group);

  snow.setTier(postfx.getPerfTier(), opts.reducedMotion);
  ornaments.setTier(postfx.getPerfTier());
  postfx.onTierChange((t) => {
    snow.setTier(t, opts.reducedMotion);
    ornaments.setTier(t);
    landmarks.setTier(t);
  });
  if (opts.forcedTier) {
    postfx.setTier(opts.forcedTier);
    postfx.lockTier();
  }

  app.tick((dt, time) => {
    tree.update(time);
    lights.update(time);
    star.update(dt, time);
    ornaments.update(time);
    snow.update(time);
    ground.update(time);
    // The rig (ticked first, main.ts) writes its yaw into root.rotation.y.
    landmarks.update(app.root.rotation.y, time);
  });

  return { tree, lights, star, ornaments, snow, ground, postfx, landmarks };
}
