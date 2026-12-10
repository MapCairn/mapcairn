// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What each exploration concept is, why it is drawn the way it is and whether
 * it is worth keeping, in the words the page shows.
 */

/** The words about one concept. */
export interface ConceptNote {
  /** The concept's name, as its heading carries it. */
  readonly name: string;
  /** Two or three sentences on what it is and why. */
  readonly rationale: string;
  /** The honest line on whether it should ship. */
  readonly verdict: string;
}

/** The three logo directions, each a refinement of the current cairn. */
export const DIRECTION_NOTES = {
  a: {
    name: "Direction A: hand-stacked",
    rationale:
      "The current mark, redrawn: pebble-shaped stones with more sides, a thin slab that overhangs the thick stone under it and a smaller stone on top, each set a little off the axis of the one below. It is the quietest of the three and changes the least. At 16 and 32 pixels it falls back to three heavy stones.",
    verdict:
      "Would I ship this? Yes, as the default. It is closest to what the project already has and the redraw fixes the stiff proportions of the original. Its weakness is that it is the least distinctive of the three.",
  },
  b: {
    name: "Direction B: on the trail",
    rationale:
      "The cairn beside the route it marks: three stones at the left, a dotted line that bends once and a ring where it ends. It says map and way without a word, and it gives the lockup a second shape to work with. The dots cannot be drawn below about 64 pixels, so the small cut keeps only the stones and the ring.",
    verdict:
      "Would I ship this? Not as the main mark. It carries two ideas, and the small cut is a different picture from the large one. It would suit a poster or a title card better than a favicon.",
  },
  c: {
    name: "Direction C: pointer",
    rationale:
      "The tagline read literally: the capstone is a flat wedge balanced across the stone below and aimed up and to the right, carried by two stones that step left and then right beneath it. It has the most character of the three and the clearest link to Mark the way. At small sizes the wedge can be read as a flag or an anvil.",
    verdict:
      "Would I ship this? Maybe. It is the most ownable and the best match for the tagline, but the stack is more awkward than A and needs another round on its proportions before it goes near the favicon.",
  },
} as const satisfies Record<string, ConceptNote>;

/** The three mascot concepts. */
export const MASCOT_NOTES = {
  stoneling: {
    name: "Mascot 1: the stoneling",
    rationale:
      "A cairn with a head: a wide base slab, a small neck stone and a large upright stone with two dot eyes and a small smile. It points with one long flat stone, and when it is lost the head tips, the brows rise and a pebble rolls away. All of its expression is in the face and in where the stones sit.",
    verdict:
      "Would I ship this? Not yet. It is the only one with real personality and it works in three poses, but with that head it reads as a stone person more than a cairn, and it is close to the line of cute. It needs a second pass with a smaller head and a taller stack.",
  },
  waymarker: {
    name: "Mascot 2: the waymarker",
    rationale:
      "A cairn doing its job: three stones, a small pennant on a thin pole and a compass disc set into the middle stone with its needle turned off the vertical. It has no face, which keeps it calm enough to sit beside documentation. It is an emblem more than a character, so it cannot show a mood.",
    verdict:
      "Would I ship this? Yes, as a spot illustration for the documentation and for empty states. The pole disappears below about 32 pixels, so it is not a mark.",
  },
  family: {
    name: "Mascot 3: the family",
    rationale:
      "Three cairns of different heights standing close, the tall one and the smallest leaning in toward the middle one, each with two dot eyes on one stone. It is the gentlest of the three and hints at a community around an open-source project. It has the least to say about maps, and below 64 pixels the three shapes merge into one.",
    verdict:
      "Would I ship this? No. It is charming, but nothing in it says maps or routes, and it is the cutest of the set.",
  },
} as const satisfies Record<string, ConceptNote>;
