import type { InkColor } from "@/lib/inputs/contract";

/** What a drawing is painted for: the board in either theme, or the picture Hoot reads. */
export type PaletteSide = "light" | "dark" | "model";
export type BoardSide = Exclude<PaletteSide, "model">;

export const palette: Record<InkColor, Record<PaletteSide, string>> = {
  ink: { light: "#1a1612", dark: "#ece3d2", model: "#171717" },
  grey: { light: "#6f6452", dark: "#ada18b", model: "#6b6b6b" },
  blue: { light: "#1f5fae", dark: "#7db3f2", model: "#0b63ce" },
  red: { light: "#b3301c", dark: "#f27f68", model: "#c62828" },
  green: { light: "#2f7045", dark: "#7fc894", model: "#1b7a36" },
  amber: { light: "#946000", dark: "#e6b04a", model: "#8f5600" },
  violet: { light: "#7446b8", dark: "#c39bf0", model: "#7a3fd1" },
};

/** The board's papers repeat `--bg-panel`, because a canvas cannot read a CSS variable. */
export const paper: Record<PaletteSide, string> = { light: "#fbf6ea", dark: "#2a241c", model: "#ffffff" };
