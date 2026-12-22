import { layoutCards } from '@/cards/card-layout';
import { STORAGE_KEY } from '@/state/store';
import type { PerfTier } from '@/types';
import type { SceneHandles } from './app-scene';
import { createGround, type GroundHandle } from './ground';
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
  snow.setTier(postfx.getPerfTier(), opts.reducedMotion);
  ornaments.setTier(postfx.getPerfTier());
  postfx.onTierChange((t) => {
    snow.setTier(t, opts.reducedMotion);
    ornaments.setTier(t);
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
  });

  return { tree, lights, star, ornaments, snow, ground, postfx };
}
