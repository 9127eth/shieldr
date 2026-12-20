import { StorageManager } from '../storage';

export type SkinId = 'atomic-hd' | 'atomic-16';
export interface GameSkin {
  id: SkinId;
  label: string;
  theme: string;
  available: boolean;
  pixelArt: boolean;
  objects: string;
  effects: string;
  space: string;
  effectFrameSize: number;
}

export const SKINS: readonly GameSkin[] = [
  { id: 'atomic-hd', theme: 'ATOMIC ARCADE', label: 'HIGH FIDELITY', available: true, pixelArt: false, objects: 'atomic-hd-objects', effects: 'atomic-hd-effects', space: 'atomic-hd-space', effectFrameSize: 256 },
  { id: 'atomic-16', theme: 'ATOMIC ARCADE', label: '16-BIT', available: true, pixelArt: true, objects: 'atomic-16-objects', effects: 'atomic-16-effects', space: 'atomic-16-space', effectFrameSize: 64 },
];

let sessionSkin: SkinId | null = null;

export function savedSkin(): GameSkin | undefined {
  let saved: string | null = null;
  try { if (StorageManager.available) saved = localStorage.getItem('shieldr_skin'); } catch { /* private browsing */ }
  // Preserve the player's rendering preference when moving to the new art direction.
  if (saved === 'orbital-hd') saved = 'atomic-hd';
  if (saved === 'orbital-16') saved = 'atomic-16';
  return SKINS.find(skin => skin.id === (sessionSkin ?? saved) && skin.available);
}

export function selectedSkin(): GameSkin {
  return savedSkin() ?? SKINS[0];
}

export function selectSkin(id: SkinId): boolean {
  if (!SKINS.some(skin => skin.id === id && skin.available)) return false;
  sessionSkin = id;
  try { if (StorageManager.available) localStorage.setItem('shieldr_skin', id); } catch { /* use default */ }
  return true;
}
