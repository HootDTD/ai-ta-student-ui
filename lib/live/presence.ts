import type { Reaction } from "@/lib/inputs/contract";

export type LiveState = {
  presence: "off" | "following" | "thinking" | "replying";
  failed: boolean;
  remark: Reaction | null;
};

export const OFF: LiveState = { presence: "off", failed: false, remark: null };

export const createPresence = (replyingMs: () => number, onChange: (state: LiveState) => void) => {
  let state = OFF;
  let replying: ReturnType<typeof setTimeout> | undefined;

  const change = (fields: Partial<LiveState>) => {
    if (fields.presence !== undefined) clearTimeout(replying);
    state = { ...state, ...fields };
    onChange(state);
  };

  return {
    read: () => state,
    change,
    show: (remark: Reaction) => {
      change({ presence: "replying", remark });
      replying = setTimeout(() => change({ presence: "following" }), replyingMs());
    },
  };
};
