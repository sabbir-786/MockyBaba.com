// Prelims topics shown only to PO. Everything else is shown to Clerk AND PO.
const PO_ONLY_PRELIMS = new Set([
  // Reasoning
  "Triangular Arrangement",
  "Pentagonal/Hexagonal Arrangement",
  "Heptagonal/Octagonal Arrangement",
  "Vacant Place Based Arrangement",
  "Year Based Puzzles",
  "Date + Month Based Puzzles",
  "Post Based Puzzles",
  "Floor + Flat Based Puzzles",
  "Selection Based Puzzles",
  "Vacant Place Based Puzzles",
  "Coded Blood Relation",
  "Coded Direction & Distance",
  "Axis Based Direction & Distance",

  // Aptitude
  "Mixed DI",
  "Caselet DI (Prelims)",
  "Caselet DI (Venn DI)",
  "Radar DI",
]);

// code: "p" = prelims, "m" = mains. Mains tracks are left as they are.
export const resolveTrack = (name, code, track) =>
  code === "p" && PO_ONLY_PRELIMS.has(name) ? "po" : track; 