import { useTheme } from "@/components/shell/useTheme";
import type { BoardSide } from "@/lib/whiteboard/palette";

export const useBoardSide = (): BoardSide => (useTheme().dark ? "dark" : "light");
