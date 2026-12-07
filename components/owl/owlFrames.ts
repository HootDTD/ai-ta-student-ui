/** Intrinsic PNG dimensions and the website's per-pose optical scale. */
export const owlFrames = {
  stand: [217, 284, 1], wave: [233, 270, .97], wave2: [268, 237, .88], perch: [139, 144, .92],
  peek: [151, 100, .52], sleep: [262, 223, .72], glide: [181, 191, .8], fly: [364, 248, .72],
  soar: [319, 229, .75], flap: [314, 261, .85], land: [313, 281, .9], hover: [185, 160, .8],
} as const;
export type OwlPose = keyof typeof owlFrames | "flying";
export type OwlSize = "xs" | "sm" | "md" | "lg";
export const flightFrames = ["glide", "fly", "soar", "flap"] as const;
