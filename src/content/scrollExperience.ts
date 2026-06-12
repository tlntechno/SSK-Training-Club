export type ScrollExperienceMode = "assist" | "css-snap" | "steps" | "native";

export const scrollExperience: {
  mode: ScrollExperienceMode;
  showBreadcrumb: boolean;
} = {
  // "css-snap" uses native browser scroll snap with no wheel hijacking.
  // Switch to "steps" for the JS gesture experiment, "assist" for gentle snap assist,
  // or "native" to disable scroll help.
  mode: "css-snap",
  showBreadcrumb: true
};
