import type { OrbitalView } from './orbital/OrbitalView';
import { savedSkin } from './skins';

// View and sprite style are independent. Switching to 3D never erases a Classic preference.
export let orbital: OrbitalView | undefined;
export let viewError = '';

export function prefersOrbital() {
  try {
    const view = localStorage.getItem('shieldr_view');
    if (view === 'classic' || view === 'orbital') return view === 'orbital';
    // Older versions stored only the player's chosen Classic style.
    return !savedSkin();
  } catch {
    return true;
  }
}

function remember(view: string) {
  try {
    localStorage.setItem('shieldr_view', view);
  } catch {
    /* session only */
  }
}

export async function enterOrbit() {
  if (orbital) return true;
  try {
    const { OrbitalView } = await import('./orbital/OrbitalView');
    orbital = await OrbitalView.load();
    viewError = '';
    remember('orbital');
    return true;
  } catch (error) {
    console.warn('Could not start Orbital 3D', error);
    viewError = '3D unavailable. Check WebGL 2 or retry.';
    // A failed download or unavailable WebGL context is not a player choice.
    return false;
  }
}

export function enterClassic() {
  orbital?.dispose();
  orbital = undefined;
  viewError = '';
  remember('classic');
}
