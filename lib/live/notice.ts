const STORAGE_KEY = "hoot_live_notice";
const VERSION = "live-1";

export const isNoticeAccepted = (): boolean => localStorage.getItem(STORAGE_KEY) === VERSION;

export const acceptNotice = (): void => localStorage.setItem(STORAGE_KEY, VERSION);
