"use client";
import { useState } from "react";
import { Book, GraduationCap, LibraryBig, MessagesSquare, Plus, Trash2 } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { DUR } from "@/lib/motion";
import { ConfirmInline } from "@/components/ui/ConfirmInline";
import { SideNav, SideNavGroup, SideNavMore, SideNavNote, SideNavRow, SideNavSection, useSideNavFolds } from "@/components/shell/SideNav";

export type HootChatSummary = { chat_id: string; search_space_id: number; title: string; updated_at: string | null };

export interface HootHistoryRailProps {
  classes: readonly { id: number; name: string }[];
  /** Every chat of the student; the rail lists the current course's only. */
  chats: readonly HootChatSummary[];
  currentClassId: number | null;
  /** May be an unsaved new chat that is not in `chats`. */
  currentChatId: string;
  /** "courses" / "chats" mark that row as the current page. */
  view: "chat" | "courses" | "chats";
  /** Chat list loading. */
  loading: boolean;
  classesLoading: boolean;
  loadingChatId: string | null;
  /** New chat in the current course. */
  onNewChat: () => void;
  /** Opens the Chats view: every course (null) or one course. */
  onOpenChats: (classId: number | null) => void;
  onOpenCourses: () => void;
  /** Omitted while no course is selected: the row is not rendered. */
  onTeachApollo?: () => void;
  onSelectClass: (classId: number) => void;
  onLoadChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
}

const FOLDED_KEY = "hoot_rail_folded_v1";
/** Recents lists this many chats; the rest are one click away in the Chats view. */
const RECENT = 10;

/** Hoot's navigation: actions on top, then the student's courses, then the current course's chats. */
export function HootHistoryRail({ classes, chats, currentClassId, currentChatId, view, loading, classesLoading, loadingChatId, onNewChat, onOpenChats, onOpenCourses, onTeachApollo, onSelectClass, onLoadChat, onDeleteChat }: HootHistoryRailProps) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const folds = useSideNavFolds(FOLDED_KEY);
  // Same fold as Notice (ConfirmInline's frame), so the swap is one curve; reduced motion keeps only the fade.
  const foldedRow = useReducedMotion() ? { opacity: 0 } : { opacity: 0, height: 0 };
  const recents = chats.filter(chat => chat.search_space_id === currentClassId);

  return <SideNav label="Courses and chats">
    <SideNavGroup>
      <SideNavRow icon={<Plus size={18} aria-hidden="true" />} onClick={onNewChat} disabled={currentClassId == null}>New chat</SideNavRow>
      <SideNavRow icon={<MessagesSquare size={18} aria-hidden="true" />} current={view === "chats" && "page"} onClick={() => onOpenChats(null)}>Chats</SideNavRow>
      <SideNavRow icon={<LibraryBig size={18} aria-hidden="true" />} current={view === "courses" && "page"} onClick={onOpenCourses}>Courses</SideNavRow>
      {onTeachApollo && <SideNavRow icon={<GraduationCap size={18} aria-hidden="true" />} onClick={onTeachApollo}>Teach Apollo</SideNavRow>}
    </SideNavGroup>

    <SideNavSection label="Your courses" folded={folds.isFolded("courses")} onToggle={() => folds.toggle("courses")}>
      {classesLoading && <SideNavNote>Loading courses…</SideNavNote>}
      {!classesLoading && classes.map(cls =>
        <SideNavRow key={cls.id} icon={<Book size={18} aria-hidden="true" />} current={cls.id === currentClassId} onClick={() => onSelectClass(cls.id)}>{cls.name}</SideNavRow>)}
    </SideNavSection>

    <SideNavSection label="Recents" folded={folds.isFolded("recents")} onToggle={() => folds.toggle("recents")}>
      {loading && recents.length === 0 && <SideNavNote>Loading chats…</SideNavNote>}
      {!loading && recents.length === 0 && <SideNavNote>No chats yet</SideNavNote>}
      <ul className="hoot-rail__list">
        {recents.slice(0, RECENT).map((chat) => {
          // Only marked while the chat is on screen: in the Courses / Chats views that row is the current page.
          const current = view === "chat" && chat.chat_id === currentChatId;
          return <li key={chat.chat_id}>
            {/* Row and confirm fold across each other (both present for one fold, same curve), so the list below
                moves by the height difference in one movement instead of collapsing and regrowing. */}
            <AnimatePresence initial={false}>
            {confirming === chat.chat_id
              ? <motion.div key="confirm" className="fold" style={{ display: "flow-root" }} initial={foldedRow}
                  animate={{ height: "auto", opacity: 1 }} exit={foldedRow} transition={{ duration: DUR.fold }}>
                  <ConfirmInline question="Delete this chat?" confirmLabel="Delete" cancelLabel="Keep"
                    onConfirm={() => { setConfirming(null); onDeleteChat(chat.chat_id); }} onCancel={() => setConfirming(null)} />
                </motion.div>
              : <motion.div key="row" className="hoot-rail__row fold" data-current={current || undefined} initial={foldedRow}
                  animate={{ height: "auto", opacity: 1 }} exit={foldedRow} transition={{ duration: DUR.fold }}>
                <SideNavRow current={current} onClick={() => onLoadChat(chat.chat_id)}>{loadingChatId === chat.chat_id ? "Loading…" : (chat.title || "Untitled chat")}</SideNavRow>
                <button type="button" className="icon-btn icon-btn--sm hoot-rail__delete" aria-label="Delete chat" onClick={() => setConfirming(chat.chat_id)}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </motion.div>}
            </AnimatePresence>
          </li>;
        })}
      </ul>
      {recents.length > RECENT && <SideNavMore onClick={() => onOpenChats(currentClassId)}>View all {recents.length}</SideNavMore>}
    </SideNavSection>
  </SideNav>;
}
