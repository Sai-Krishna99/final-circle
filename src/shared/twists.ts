import type { TwistId } from './engine/config';

/** What players are told about each day's twist. */
export const TWIST_INFO: Record<TwistId, { label: string; blurb: string }> = {
  none: { label: 'Standard island', blurb: 'No twist on this island.' },
  'rich-island': { label: 'Rich island', blurb: 'More gear on the ground than usual.' },
  'heavy-drop': { label: 'Heavy drop', blurb: 'The last crate is worth 8.' },
  'three-hearts': { label: 'Three hearts', blurb: 'Everyone starts with three hearts.' },
  'double-drop': { label: 'Double drop', blurb: 'Two crates of 3 land on Move 2, and the last crate is worth 6.' },
  fog: { label: 'Fog bank', blurb: 'You can see how many players are on a square, not their gear.' },
};
