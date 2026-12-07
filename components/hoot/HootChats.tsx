"use client";
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Menu } from "@/components/ui/Menu";
import type { HootChatSummary } from "./HootHistoryRail";

export interface HootChatsProps {
  classes: readonly { id: number; name: string }[];
  /** Every chat of the student, most recent first. */
  chats: readonly HootChatSummary[];
  /** The one course shown, or null for all courses. */
  filterClassId: number | null;
  onFilterChange: (classId: number | null) => void;
  currentChatId: string;
  loading: boolean;
  loadingChatId: string | null;
  onLoadChat: (chatId: string, classId: number) => void;
}

function relativeTime(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const mins = Math.floor((Date.now() - date.getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString();
}

/** The Chats view of the Hoot home: every past chat under its course, searchable by title. */
export function HootChats({ classes, chats, filterClassId, onFilterChange, currentChatId, loading, loadingChatId, onLoadChat }: HootChatsProps) {
  const titleId = useId();
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const shownClasses = filterClassId == null ? classes : classes.filter(c => c.id === filterClassId);
  // Search narrows the chats but keeps them under their course; a course with no match drops out.
  const groups = shownClasses
    .map(cls => ({ cls, chats: chats.filter(chat => chat.search_space_id === cls.id && (!needle || (chat.title || "").toLowerCase().includes(needle))) }))
    .filter(group => group.chats.length > 0);
  const total = groups.reduce((sum, group) => sum + group.chats.length, 0);
  const filterName = filterClassId == null ? "All courses" : classes.find(c => c.id === filterClassId)?.name ?? "All courses";
  const note = loading && chats.length === 0 ? "Loading chats…"
    : total > 0 ? (needle ? `${total} ${total === 1 ? "chat matches" : "chats match"}` : "")
    : needle ? `No chats match “${query.trim()}”` : "No chats yet";

  return <section className="hoot-chats" aria-labelledby={titleId}>
    <h1 className="t-display hoot-chats__title" id={titleId}>Chats</h1>
    <div className="hoot-chats__controls">
      <input type="search" className="input hoot-chats__search" placeholder="Search chats…" aria-label="Search chats by title"
        value={query} onChange={event => setQuery(event.target.value)} />
      <Menu label={`Course: ${filterName}`}
        trigger={<><span className="hoot-chats__filter">{filterName}</span><ChevronDown size={12} aria-hidden="true" /></>}
        items={[
          { id: "all", label: "All courses", current: filterClassId == null, onSelect: () => onFilterChange(null) },
          ...classes.map((cls, i) => ({ id: String(cls.id), label: cls.name, current: cls.id === filterClassId, groupStart: i === 0, onSelect: () => onFilterChange(cls.id) })),
        ]} />
    </div>
    <p className="t-small hoot-chats__note" role="status">{note}</p>
    {groups.map(({ cls, chats: classChats }) => <section key={cls.id} className="hoot-chats__group" aria-label={cls.name}>
      <h2 className="t-label hoot-chats__course">{cls.name}</h2>
      <ul className="hoot-chats__list">
        {classChats.map(chat => <li key={chat.chat_id}>
          <button type="button" className="hoot-chats__row" aria-current={chat.chat_id === currentChatId || undefined} onClick={() => onLoadChat(chat.chat_id, cls.id)}>
            <span className="hoot-chats__name">{loadingChatId === chat.chat_id ? "Loading…" : (chat.title || "Untitled chat")}</span>
            <span className="t-label">{relativeTime(chat.updated_at)}</span>
          </button>
        </li>)}
      </ul>
    </section>)}
  </section>;
}
