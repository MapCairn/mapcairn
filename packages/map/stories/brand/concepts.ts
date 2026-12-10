// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What each exploration concept is, why it is drawn the way it is and how it
 * is assessed, in the words the page shows.
 */

/** The words about one concept. */
export interface ConceptNote {
  /** The concept's name, as its heading carries it. */
  readonly name: string;
  /** Two or three sentences on what it is and why. */
  readonly rationale: string;
  /** The assessment of whether it is worth taking further, starting "Assessment:". */
  readonly assessment: string;
}

/** The issue where the choice is made, named on the pages. */
export const DECISION_ISSUE = "#1552";

/** The line that says nothing here is chosen yet and where to comment. */
export const NOT_CHOSEN = `Nothing is chosen yet: the choice is made on issue ${DECISION_ISSUE}, where comments are welcome.`;

/** The three logo directions, each a refinement of the current cairn. */
export const DIRECTION_NOTES = {
  a: {
    name: "Direction A: hand-stacked (exploration)",
    rationale:
      "The current mark, redrawn: pebble-shaped stones with more sides, a thin slab that overhangs the thick stone under it and a smaller stone on top, each set a little off the axis of the one below. It is the quietest of the three and changes the least. At 16 and 32 pixels it falls back to three heavy stones.",
    assessment:
      "Assessment: the leading candidate. It is closest to the current mark, and it varies the stone sizes more than the original does. Its weakness is that it is the least distinctive of the three.",
  },
  b: {
    name: "Direction B: on the trail (exploration)",
    rationale:
      "The cairn beside the route it marks: three stones at the left, a dotted line that bends once and a ring where it ends. It says map and way without a word, and it gives the lockup a second shape to work with. The dots cannot be drawn below about 64 pixels, so the small cut keeps only the stones and the ring.",
    assessment:
      "Assessment: not recommended as the main mark. It carries two ideas, and the small cut is a different picture from the large one. It could suit a poster or a title card better than a favicon.",
  },
  c: {
    name: "Direction C: pointer (exploration)",
    rationale:
      'The tagline "Mark the way." read literally: the capstone is a flat wedge balanced across the stone below and aimed up and to the right, carried by two stones that step left and then right beneath it. It has the most character of the three. At small sizes the wedge can be read as a flag.',
    assessment:
      "Assessment: possible, with more work. It is the most distinctive and the closest to the tagline, but the stack is more awkward than A and needs another round on its proportions before it is considered for the favicon.",
  },
} as const satisfies Record<string, ConceptNote>;

/** The three mascot concepts. */
export const MASCOT_NOTES = {
  stoneling: {
    name: "Mascot 1: the stoneling (exploration)",
    rationale:
      "A cairn with a head: a wide base slab, a small neck stone and a large upright stone with two dot eyes and a small smile. It points with one long flat stone, and when it is lost the head tips, the brows rise and a pebble rolls away. All of its expression is in the face and in where the stones sit.",
    assessment:
      "Assessment: the most promising character, but not ready. It is the only one with a face and it works in three poses, but the large head reads less like a cairn and more like a figure, and the face is close to the line of too friendly. It needs a second pass with a smaller head and a taller stack.",
  },
  waymarker: {
    name: "Mascot 2: the waymarker (exploration)",
    rationale:
      "A cairn doing its job: three stones, a small pennant on a thin pole and a compass disc set into the middle stone with its needle turned off the vertical. It has no face, which keeps it calm enough to sit beside documentation. It is an emblem more than a character, so it cannot show a mood.",
    assessment:
      "Assessment: suitable as a spot illustration for the documentation and for empty states. The pole disappears below about 32 pixels, so it is not a mark.",
  },
  family: {
    name: "Mascot 3: the family (exploration)",
    rationale:
      "Three cairns of different heights standing close, the tall one and the smallest leaning in toward the middle one, each with two dot eyes on one stone. It is the gentlest of the three and hints at a community around an open-source project. It has the least to say about maps, and below 64 pixels the three shapes merge into one.",
    assessment:
      "Assessment: not recommended. Nothing in it says maps or routes, and it is the most playful of the set.",
  },
} as const satisfies Record<string, ConceptNote>;
