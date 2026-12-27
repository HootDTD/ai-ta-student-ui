"use client";

import { useState, useRef, useCallback, useEffect, useLayoutEffect } from 'react';
import { flushSync } from 'react-dom';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { PanelLeft } from 'lucide-react';
import MathMarkdown from '@/components/MathMarkdown';
import {
  SUPABASE_AUTH_ENABLED,
  clearStoredSession,
  ensureActiveSession,
  loadStoredSession,
  saveStoredSession,
  signInWithPassword,
  signUpWithPassword,
  type StoredSession,
} from './lib/auth';
import type { CitationMeta } from '@/components/CitationChip';
import { SourceNotes } from '@/components/chat/SourceNotes';
import AuthBrand from '@/components/AuthBrand';
import BootScreen from '@/components/BootScreen';
import SignInForm from '@/components/hoot/SignInForm';
import { Owl } from '@/components/owl/Owl';
import { TopBar } from '@/components/shell/TopBar';
import { AppMenu } from '@/components/shell/AppMenu';
import { Notice } from '@/components/ui/Notice';
import { Transcript } from '@/components/chat/Transcript';
import { Turn } from '@/components/chat/Turn';
import type { ComposerHandle } from '@/components/chat/Composer';
import { JumpToLatest } from '@/components/chat/JumpToLatest';
import { HootComposer } from '@/components/hoot/HootComposer';
import { HootShell } from '@/components/hoot/HootShell';
import { sheetIsModal } from '@/components/ui/Sheet';
import { HootHistoryRail } from '@/components/hoot/HootHistoryRail';
import { HootCourses } from '@/components/hoot/HootCourses';
import { HootChats } from '@/components/hoot/HootChats';
import { type Held, HeldTurn } from '@/components/hoot/HeldTurn';
import { ReadingCard } from '@/components/hoot/ReadingCard';
import { SentWork } from '@/components/hoot/SentWork';
import { TurnImages } from '@/components/hoot/TurnImages';
import type { SketchHandle } from '@/components/hoot/useSketch';
import type { SpeechHandle } from '@/components/hoot/useSpeech';
import { HootThinking, HOOT_STAGE_WORDS } from '@/components/hoot/HootThinking';
import { StageTrail } from '@/components/wait/StageTrail';
import { DUR, EASE } from '@/lib/motion';
import { listMyClasses } from '@/lib/apollo/api';
import { APOLLO_ONLY } from '@/lib/flags';
import { type ChatTurn, type Message, findStored, newMessageId, toMessages } from '@/lib/chat/messages';
import { type ConfirmedReading, type Reading, type Sketch, type Work, interpretationSchema, SKETCHED_QUESTION } from '@/lib/inputs/contract';
import { toDataUrl } from '@/lib/inputs/dom/dataUrl';
import { useLatest } from '@/lib/inputs/dom/useLatest';
import { toSpeech } from '@/lib/inputs/draft/speech';
import { turnToWork } from '@/lib/inputs/draft/toRequest';
import { type Attachment, type TurnDraft, isEmptyDraft } from '@/lib/inputs/draft/turnDraft';
import { useWorkDraft } from '@/lib/inputs/draft/useWorkDraft';
import { EMPTY_TURN } from '@/lib/inputs/draft/workDraft';
import { type FailureNotice, type WorkFailure, failureNotice } from '@/lib/inputs/failures';
import { continueSketch } from '@/lib/inputs/timeline';
import { readSseFrames } from '@/lib/sse';
import { useSpeechAvailable } from '@/lib/voice/useSpeechAvailable';

type ChatSummary = {
  chat_id: string;
  search_space_id: number;
  title: string;
  turn_count: number;
  created_at: string | null;
  updated_at: string | null;
};

type ParsedAnswer = {
  answerText: string;
  citations: string[] | null;
  results: Record<string, string> | null;
};

function parseAnswer(fullText: string): ParsedAnswer {
  const trimmed = fullText.trim();
  if (!trimmed) {
    return { answerText: '', citations: null, results: null };
  }

  const lines = trimmed.split('\n');
  const workingLines = [...lines];
  let citations: string[] | null = null;

  let citationLineIndex = -1;
  for (let i = workingLines.length - 1; i >= 0; i -= 1) {
    const rawLine = workingLines[i];
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    if (/^Citations:/i.test(line)) {
      citationLineIndex = i;
      const matches = line.replace(/^Citations:/i, '').match(/\[[^\]]+\]/g);
      if (matches && matches.length) {
        citations = matches.map((m) => m.trim());
      } else {
        citations = [];
      }
      break;
    }
    const markers = line.match(/\[[^\]]+\]/g);
    const remainder = line.replace(/\[[^\]]+\]/g, '').trim();
    if (markers && markers.length && remainder === '') {
      citationLineIndex = i;
      citations = markers.map((m) => m.trim());
      break;
    }
    if (markers) {
      break;
    }
  }

  if (citationLineIndex >= 0) {
    workingLines.splice(citationLineIndex, 1);
    while (workingLines.length && workingLines[workingLines.length - 1].trim() === '') {
      workingLines.pop();
    }
  }

  let results: Record<string, string> | null = null;
  for (let i = 0; i < workingLines.length; i += 1) {
    const rawLine = workingLines[i];
    const line = rawLine.trim();
    if (/^Results:/i.test(line)) {
      const collected: Record<string, string> = {};
      let j = i + 1;
      for (; j < workingLines.length; j += 1) {
        const entryLine = workingLines[j].trim();
        if (!entryLine) {
          j += 1;
          break;
        }
        if (!entryLine.startsWith('- ')) {
          break;
        }
        const withoutDash = entryLine.slice(2).trim();
        if (!withoutDash) {
          continue;
        }
        const eqIndex = withoutDash.indexOf('=');
        if (eqIndex >= 0) {
          const key = withoutDash.slice(0, eqIndex).trim();
          const value = withoutDash.slice(eqIndex + 1).trim();
          if (key) {
            collected[key] = value;
          }
        } else {
          collected[withoutDash] = '';
        }
      }
      if (Object.keys(collected).length) {
        results = collected;
      }
      workingLines.splice(i, j - i);
      break;
    }
  }

  const answerText = workingLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { answerText, citations: citations && citations.length ? citations : null, results };
}

const CONNECTION_ERROR = 'Error connecting to AI service.';
const CUT_OFF = '[error] Your work was sent, but the connection was lost before Hoot answered.';

/** Error turns the stream/HTTP/network paths already produce (presentation only). */
function isErrorContent(content: string): boolean {
  return content.startsWith('[error]') || content === CONNECTION_ERROR;
}

type ClassOption = { id: number; slug: string; name: string; subject_name: string };

async function fetchClasses(accessToken: string, signal?: AbortSignal): Promise<ClassOption[]> {
  if (!accessToken) {
    throw new Error('Missing bearer token.');
  }
  const resp = await fetch('/api/my-classes', {
    cache: 'no-store',
    signal,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(text || `Failed to load classes (${resp.status})`);
  }
  const data = await resp.json();
  if (!Array.isArray(data)) {
    throw new Error('Unexpected class response format');
  }
  const normalized: ClassOption[] = data
    .map((row: unknown) => {
      const obj = row as Partial<ClassOption> & { id?: number | string };
      const id = Number(obj.id);
      if (!Number.isFinite(id) || id <= 0) return null;
      return {
        id,
        slug: String(obj.slug || ''),
        name: String(obj.name || ''),
        subject_name: String(obj.subject_name || ''),
      };
    })
    .filter((row: ClassOption | null): row is ClassOption => row !== null);
  return normalized;
}

async function fetchTurns(chatId: string, accessToken: string): Promise<ChatTurn[]> {
  const resp = await fetch(`/api/chats/${encodeURIComponent(chatId)}`, {
    cache: 'no-store',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) throw new Error(`Failed to load chat (${resp.status})`);
  const data = await resp.json();
  return data.turns || [];
}

export default function Page() {
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [session, setSession] = useState<StoredSession | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState('');
  const [classOptions, setClassOptions] = useState<ClassOption[]>([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [classesError, setClassesError] = useState<string | null>(null);
  const [selectedClassId, setSelectedClassId] = useState<number | null>(null);
  const [waitStages, setWaitStages] = useState<string[]>([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Main column: the chatbot, the Courses view (every course as a card), or the Chats view (past chats by course).
  const [view, setView] = useState<'chat' | 'courses' | 'chats'>('chat');
  // Chats view: the one course shown, or null for all courses.
  const [chatsFilter, setChatsFilter] = useState<number | null>(null);
  const [chatList, setChatList] = useState<ChatSummary[]>([]);
  const [chatListLoading, setChatListLoading] = useState(false);
  const [loadingChatId, setLoadingChatId] = useState<string | null>(null);
  const router = useRouter();

  const [formError, setFormError] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string>('');
  const SHOW_PREVIEWS =
    (process.env.NEXT_PUBLIC_SHOW_CITATION_PREVIEWS || '').toString().trim() === '1';
  const composerRef = useRef<ComposerHandle>(null);
  const sketchRef = useRef<SketchHandle>(null);
  const speechRef = useRef<SpeechHandle>(null);
  const isReplacing = useRef(false);
  const work = useWorkDraft();
  const speechAvailable = useSpeechAvailable(authReady && session !== null && !APOLLO_ONLY);
  const latestAttachments = useLatest(attachments);
  const latestSession = useLatest(session);
  const [held, setHeld] = useState<Held[]>([]);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);
  const pinnedTopRef = useRef(0);
  const [showJump, setShowJump] = useState(false);

  // On wide screens the rail starts open: set during the render that first mounts the signed-in shell (React
  // re-renders before committing), so the in-layout column is present from its first frame with no opening
  // animation. authReady is only set in an effect, so this never runs during hydration; below 1200px the
  // modal sheet stays closed.
  const [railDefaulted, setRailDefaulted] = useState(false);
  if (authReady && session && SUPABASE_AUTH_ENABLED && !APOLLO_ONLY && !railDefaulted) {
    setRailDefaulted(true);
    if (!sheetIsModal()) setSidebarOpen(true);
  }

  const selectedClassObj = classOptions.find((c) => c.id === selectedClassId);
  const accessToken = session?.access_token || '';
  const accountLabel = session?.user_email || session?.user_id || 'this account';

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!SUPABASE_AUTH_ENABLED) {
        console.error('Auth is not configured: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set.');
        if (!cancelled) {
          setAuthError("Hoot isn't fully set up yet. Please contact your administrator.");
          setSession(null);
          setAuthReady(true);
        }
        return;
      }

      const stored = loadStoredSession();
      const active = await ensureActiveSession(stored);
      if (cancelled) return;
      if (active) {
        saveStoredSession(active);
        setSession(active);
      } else {
        clearStoredSession();
        setSession(null);
        work.clear(); // signed out on another page, or expired: the next student must not find the draft
      }
      setAuthReady(true);
    })().catch((err: unknown) => {
      if (cancelled) return;
      const msg = err instanceof Error ? err.message : 'Failed to initialize auth session.';
      setAuthError(msg);
      setSession(null);
      setAuthReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [work]);

  // Follow mode: stick to the bottom only while the reader is within 80px of it.
  const pinToEnd = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    pinnedTopRef.current = el.scrollTop;
  }, []);
  const onScrollerScroll = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    // The event of a pin can arrive after the content has grown again: that is not the reader scrolling away.
    const isOwnPin = followRef.current && el.scrollTop === pinnedTopRef.current;
    const near = isOwnPin || el.scrollHeight - el.scrollTop - el.clientHeight <= 80;
    followRef.current = near;
    setShowJump(!near);
  }, []);
  useLayoutEffect(() => {
    if (view === 'chat' && followRef.current) pinToEnd();
  }, [messages, waitStages, view, held, pinToEnd]);
  // The dock grows with the sketch tile and the text: a reader at the end stays there.
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (view === 'chat' && followRef.current) pinToEnd();
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [view, session, pinToEnd]);
  // The scroller is shared by the views: Courses and Chats open at their top, the chat comes back pinned to its end.
  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    if (view === 'chat') {
      followRef.current = true;
      setShowJump(false);
      el.scrollTop = el.scrollHeight;
    } else {
      el.scrollTop = 0;
    }
  }, [view]);
  const jumpToLatest = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
    followRef.current = true;
    setShowJump(false);
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!accessToken) {
      setClassOptions([]);
      setSelectedClassId(null);
      setClassesError(null);
      setClassesLoading(false);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    setClassesLoading(true);
    (async () => {
      try {
        const data = await fetchClasses(accessToken, controller.signal);
        if (!cancelled) {
          setClassOptions(data);
          if (data.length > 0) {
            setSelectedClassId(data[0].id);
            setClassesError(null);
          } else {
            setSelectedClassId(null);
            setClassesError('You are not enrolled in any classes. Ask your instructor for a join code.');
          }
        }
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof DOMException && err.name === 'AbortError'
              ? 'Loading classes timed out. Check backend connectivity.'
              : err instanceof Error
                ? err.message
                : 'Failed to load classes.';
          setClassesError(msg);
          setClassOptions([]);
          setSelectedClassId(null);
        }
      } finally {
        if (!cancelled) {
          setClassesLoading(false);
        }
        clearTimeout(timer);
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [accessToken, authReady]);

  const createNewChatId = useCallback(() => {
    const id = `chat-${Math.random().toString(16).slice(2, 10)}`;
    setChatId(id);
    setMessages([]);
    return id;
  }, []);

  useEffect(() => {
    if (!session) {
      setChatId('');
      return;
    }
    // On login, start a fresh chat
    createNewChatId();
  }, [session, createNewChatId]);

  // Every chat of the user, across classes (each row carries its search_space_id); the rail groups them by class.
  const fetchChatList = useCallback(async () => {
    if (!accessToken) {
      setChatList([]);
      return;
    }
    setChatListLoading(true);
    try {
      const resp = await fetch('/api/chats', {
        cache: 'no-store',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!resp.ok) throw new Error('Failed to load chats');
      const data = (await resp.json()) as ChatSummary[];
      const chats = Array.isArray(data) ? data.filter((c) => c.turn_count > 0) : [];
      setChatList(chats.map((c) => (c.title === SKETCHED_QUESTION ? { ...c, title: 'Sketch' } : c)));
    } catch {
      setChatList([]);
    } finally {
      setChatListLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    if (!authReady || !accessToken) {
      setChatList([]);
      return;
    }
    void fetchChatList();
  }, [authReady, accessToken, fetchChatList]);

  // Pick up proactive token refreshes: <SessionRefresher /> (app/layout.tsx)
  // keeps the localStorage session fresh; this page holds the token in React
  // state, so poll storage cheaply and adopt a rotated token when it appears.
  useEffect(() => {
    if (!authReady || !session) return;
    const adopt = () => {
      const stored = loadStoredSession();
      if (stored?.access_token && stored.access_token !== session.access_token) {
        setSession(stored);
      }
    };
    const timer = setInterval(adopt, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') adopt();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [authReady, session]);

  // Apollo-only deployments: "/" stays the sign-in screen, but signed-in
  // users go straight to the Apollo surface instead of Hoot chat.
  useEffect(() => {
    if (!APOLLO_ONLY || !authReady || !session) return;
    let cancelled = false;
    listMyClasses()
      .then((classes) => {
        if (cancelled) return;
        router.replace(classes.length ? `/apollo?class=${classes[0].id}` : '/apollo');
      })
      .catch(() => {
        if (!cancelled) router.replace('/apollo');
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, session, router]);

  // Picking a chat only dismisses the rail when it is a modal sheet covering the page (narrow screens).
  // As the in-layout sidebar it stays open until the student presses the sidebar button.
  const dismissRailSheet = useCallback(() => {
    if (sheetIsModal()) setSidebarOpen(false);
  }, []);

  // A chat belongs to its course: the backend rejects a chat sent under another course ("search_space_id
  // mismatch"), so switching course always starts a fresh chat there.
  const handleNewChat = useCallback(() => {
    createNewChatId();
    setFormError(null);
    setView('chat');
    dismissRailSheet();
  }, [createNewChatId, dismissRailSheet]);

  // Sidebar course row or Courses card: open that course's chatbot. The current course keeps its open chat.
  const handleSelectClass = useCallback((classId: number) => {
    if (classId !== selectedClassId) {
      setSelectedClassId(classId);
      createNewChatId();
      setFormError(null);
    }
    setView('chat');
    dismissRailSheet();
  }, [selectedClassId, createNewChatId, dismissRailSheet]);

  const handleOpenCourses = useCallback(() => {
    setView('courses');
    dismissRailSheet();
  }, [dismissRailSheet]);

  const handleOpenChats = useCallback((classId: number | null) => {
    setChatsFilter(classId);
    setView('chats');
    dismissRailSheet();
  }, [dismissRailSheet]);

  const handleLoadChat = useCallback(async (targetChatId: string, classId: number) => {
    if (!accessToken) {
      return;
    }
    if (targetChatId === chatId) {
      setView('chat');
      dismissRailSheet();
      return;
    }
    setLoadingChatId(targetChatId);
    try {
      const loadedMessages = toMessages(targetChatId, await fetchTurns(targetChatId, accessToken));
      setSelectedClassId(classId);
      setChatId(targetChatId);
      setMessages(loadedMessages);
      setView('chat');
      dismissRailSheet();
    } catch {
      setFormError('Failed to load chat history.');
    } finally {
      setLoadingChatId(null);
    }
  }, [accessToken, chatId, dismissRailSheet]);

  const handleDeleteChat = useCallback(async (targetChatId: string) => {
    if (!accessToken) return;
    try {
      const resp = await fetch(`/api/chats/${encodeURIComponent(targetChatId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (resp.status !== 204 && !resp.ok) throw new Error('Failed to delete chat');
      // If we deleted the active chat, start a new one
      if (targetChatId === chatId) {
        createNewChatId();
      }
      setChatList((prev) => prev.filter((c) => c.chat_id !== targetChatId));
    } catch {
      setFormError('Failed to delete chat.');
    }
  }, [accessToken, chatId, createNewChatId]);

  const addFiles = useCallback(async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'));
    const limited = imgs.slice(0, 6);
    const MAX_MB = 5;
    const filtered = limited.filter((f) => f.size <= MAX_MB * 1024 * 1024);
    const converted = await Promise.all(
      filtered.map(async (f) => ({
        name: f.name,
        type: f.type,
        size: f.size,
        dataUrl: await toDataUrl(f),
      })),
    );
    setAttachments((prev) => [...prev, ...converted]);
  }, []);

  const removeAttachment = (idx: number) =>
    setAttachments((prev) => prev.filter((_, i) => i !== idx));

  const handleSignIn = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    if (!email.trim() || !password) {
      setAuthError('Email and password are required.');
      return;
    }
    setAuthLoading(true);
    try {
      const nextSession = await signInWithPassword(email.trim(), password);
      saveStoredSession(nextSession);
      setSession(nextSession);
      setPassword('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign in failed.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignUp = async () => {
    setAuthError(null);
    setAuthNotice(null);
    if (!email.trim() || !password) {
      setAuthError('Email and password are required.');
      return;
    }
    setAuthLoading(true);
    try {
      const result = await signUpWithPassword(email.trim(), password);
      if (result.session) {
        saveStoredSession(result.session);
        setSession(result.session);
        setPassword('');
        return;
      }
      setAuthNotice(
        result.requiresEmailConfirmation
          ? 'Account created. Check your email to confirm, then sign in.'
          : 'Account created. You can sign in now.',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign up failed.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = () => {
    clearStoredSession();
    setSession(null);
    setMessages([]);
    composerRef.current?.clear();
    work.clear();
    setHeld([]);
    setAttachments([]);
    setClassOptions([]);
    setSelectedClassId(null);
    setChatId('');
    setChatList([]);
    setSidebarOpen(false);
    setView('chat');
  };

  const loadDraft = (draft: TurnDraft, returned?: FailureNotice) => {
    work.load(draft, returned);
    composerRef.current?.restore(draft.text);
    setAttachments(draft.attachments);
  };

  /** Puts a turn into the composer. A draft that is already there is set aside, never lost. */
  const compose = (draft: TurnDraft) => {
    const current: TurnDraft = { ...work.turn(), attachments: latestAttachments.current };
    followRef.current = true;
    flushSync(() => {
      if (!isEmptyDraft(current)) setHeld((prev) => [...prev, { id: newMessageId(), draft: current, failure: null }]);
      loadDraft(draft);
    });
    sketchRef.current?.focusDraft();
  };

  /** Replacing the draft ends a recording. Its last words are waited for, and when some are missing the draft stays. */
  const replaceDraft = async (replace: () => void) => {
    if (isReplacing.current) return;
    isReplacing.current = true;
    const isFinished = await speechRef.current?.finish();
    isReplacing.current = false;
    if (isFinished) replace();
  };

  const release = (turn: Held) => setHeld((prev) => prev.filter((other) => other !== turn));

  const continueFrom = (sketch: Sketch, opener: HTMLElement) => {
    const boardEvents = continueSketch(sketch.events);
    const current = work.turn();
    if (current.boardEvents.length > 0 || current.segments.length > 0) compose({ ...EMPTY_TURN, attachments: [], boardEvents });
    else work.load({ ...current, sketch: null, boardEvents });
    void sketchRef.current?.open(opener);
  };

  const send = async (draft: TurnDraft, confirmed: ConfirmedReading | null, onAccepted: () => void) => {
    const { attachments: attachmentsToSend, sketch } = draft;
    const questionText = draft.text.trim();
    const speech = toSpeech(draft);
    const isWork = sketch !== null || speech.length > 0;
    if (!questionText && attachmentsToSend.length === 0 && !isWork) return;
    if (isWork && loading) return;
    if (!accessToken) {
      setFormError('Sign in is required before sending messages.');
      return;
    }
    if (selectedClassId == null) {
      setFormError('Select a class before asking.');
      return;
    }
    if (!chatId) {
      setFormError('Chat session is not ready yet. Please try again.');
      return;
    }
    setFormError(null);

    const now = new Date().toISOString();
    const userMessage: Message = {
      id: newMessageId(),
      role: 'user',
      content: questionText,
      attachments: attachmentsToSend,
      work: isWork ? { sketch: sketch && sketch.display, speech, draft } : undefined,
      created_at: now,
    };
    const assistantPlaceholder: Message = { id: newMessageId(), role: 'assistant', content: '', created_at: now };
    const reply = (fields: Partial<Message>) =>
      setMessages((prev) => prev.map((m) => (m.id === assistantPlaceholder.id ? { ...m, ...fields } : m)));

    setMessages([...messages, userMessage, assistantPlaceholder]);
    onAccepted();
    followRef.current = true;
    setWaitStages([]);
    setLoading(true);

    const isSameStudent = () => latestSession.current?.user_id === session?.user_id;
    let sentWork: Work | null = null;
    let reading: Reading | null = null;
    let reached = false;

    // Drawing and explaining take effort, so a work turn Hoot did not begin to answer is taken out of the chat and kept (C-6).
    const giveBack = (failure: WorkFailure) => {
      if (!isSameStudent()) return;
      const notice = failureNotice(failure, confirmed ? 'correction' : sketch ? 'sketch' : 'speech');
      setMessages((prev) => prev.filter((m) => m.id !== userMessage.id && m.id !== assistantPlaceholder.id));
      if (confirmed) setFormError(notice.text);
      else if (work.isBegun() || latestAttachments.current.length > 0) setHeld((prev) => [...prev, { id: newMessageId(), draft, failure: notice }]);
      else loadDraft(draft, notice);
    };

    // Without a reading or an error the turn may still have been stored before the connection was lost (S-5).
    const recover = async () => {
      const turns = await fetchTurns(chatId, accessToken).catch(() => []);
      const stored = sentWork && findStored(turns, questionText, sentWork);
      if (stored) reply({ reading: stored.reading, content: stored.answer?.content || CUT_OFF, citations: stored.answer?.citations });
      else giveBack(reached ? 'pipeline_failed' : 'not_sent');
    };

    try {
      if (isWork) {
        sentWork = await turnToWork(draft, confirmed);
        if (!sentWork) return giveBack('too_many_shapes');
      }
      const res = await fetch('/api/ask/stream', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          chat_id: chatId,
          search_space_id: selectedClassId,
          question: questionText,
          attachments: attachmentsToSend.map((a) => ({
            name: a.name,
            mime: a.type,
            data_url: a.dataUrl,
          })),
          ...(sentWork && { work: sentWork }),
        }),
      });

      if (!res.ok) {
        if (isWork) return giveBack('not_sent');
        const errorBody = await res.text();
        reply({ content: errorBody || '[error] Failed to get an answer from the AI service.' });
        return;
      }

      if (!res.body) {
        reply({ content: '[error] No response stream' });
        return;
      }
      reached = true;

      let answerText = '';
      let citations: CitationMeta[] = [];
      let streamedAnswer = '';
      let failure: WorkFailure | null = null;

      // Framing (buffer, `\n\n` split, `event:`/`data:` lines) lives in
      // `lib/sse.ts`, shared with the Apollo turn stream. This loop owns only
      // Hoot's event vocabulary.
      for await (const frame of readSseFrames(res.body)) {
        try {
          const payload = JSON.parse(frame.data);
          if (frame.event === 'status') {
            setLoadingStatus(payload.message || '');
            const word = typeof payload.stage === 'string' ? HOOT_STAGE_WORDS[payload.stage] : undefined;
            if (word) setWaitStages((prev) => (prev.includes(word) ? prev : [...prev, word]));
          } else if (frame.event === 'reasoning') {
            // Reasoning deltas are intentionally not surfaced to students.
          } else if (frame.event === 'interpretation') {
            const { saved, ...read } = interpretationSchema.parse(payload);
            reading = read;
            reply({ reading, unsaved: !saved });
          } else if (frame.event === 'token') {
            if (isWork && !reading) continue; // an answer that never saw the work is not shown
            streamedAnswer += typeof payload.text === 'string' ? payload.text : '';
            setWaitStages((prev) => (prev.includes('Writing') ? prev : [...prev, 'Writing']));
            reply({ content: streamedAnswer });
          } else if (frame.event === 'answer') {
            answerText = typeof payload.answer === 'string' ? payload.answer : '';
            citations = Array.isArray(payload.citations) ? payload.citations : [];
          } else if (frame.event === 'error') {
            answerText = payload.message || '[error] Unknown error';
            failure = payload.code ?? 'pipeline_failed';
          }
        } catch {
          // Ignore malformed SSE data
        }
      }

      if (isWork && !reading) {
        if (failure) giveBack(failure);
        else await recover();
        return;
      }
      reply({ content: answerText || streamedAnswer || (isWork ? CUT_OFF : ''), citations });
    } catch {
      if (isWork && !reading) await recover();
      else reply({ content: isWork ? CUT_OFF : CONNECTION_ERROR });
    } finally {
      setLoading(false);
      setLoadingStatus('');
      setWaitStages([]);
      if (isSameStudent()) void fetchChatList();
    }
  };

  const sendComposer = () =>
    void send({ ...work.turn(), attachments }, null, () => {
      composerRef.current?.clear();
      work.clear();
      setAttachments([]);
    });

  const generateReport = () => {
    if (!messages.length) {
      alert('Start a conversation before generating a report.');
      return;
    }

    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const mdToHtml = (md: string): string => {
      let h = esc(md);
      h = h.replace(/^#{1,6} (.+)$/gm, '<strong>$1</strong>');
      h = h.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      h = h.replace(/\*(.+?)\*/g, '<em>$1</em>');
      return h;
    };

    const promptText = (m: Message) => m.content || (m.work ? 'Sketch (no typed text)' : '');

    const now = new Date();
    const dateStr = now.toLocaleDateString('en-AU', { year: 'numeric', month: 'long', day: 'numeric' });
    const timeStr = now.toLocaleTimeString('en-AU', { hour: '2-digit', minute: '2-digit' });
    const subject = selectedClassObj?.subject_name || selectedClassObj?.name || '—';
    const userTurns = messages.filter((m) => m.role === 'user');
    const allCitations = messages.flatMap((m) => m.citations ?? []);
    const uniqueCitations = [...new Map(allCitations.map((c) => [c.label, c])).values()];

    const turnsHtml = messages
      .filter((m) => m.content || !m.reading)
      .map((m) => {
        const isUser = m.role === 'user';
        const cleanContent = isUser
          ? esc(promptText(m))
          : mdToHtml(parseAnswer(m.content).answerText || m.content);
        const citLabels = m.citations?.map((c) => esc(c.label)).join(', ') || '';
        return `
        <div class="turn ${isUser ? 'turn--user' : 'turn--ai'}">
          <div class="turn-label">${isUser ? 'Student Prompt' : 'Hoot AI Response'}</div>
          <div class="turn-body">${cleanContent}</div>
          ${citLabels ? `<div class="turn-sources">Sources referenced: ${citLabels}</div>` : ''}
        </div>`;
      })
      .join('\n');

    const citationsHtml = uniqueCitations.length
      ? `<section class="section">
          <h2>Sources Referenced by AI</h2>
          <ul>${uniqueCitations
            .map(
              (c) =>
                `<li><strong>${esc(c.label)}</strong>${c.file ? ` — ${esc(c.file)}` : ''}${typeof c.page === 'number' ? `, p.\u00a0${c.page}` : ''}</li>`,
            )
            .join('')}</ul>
        </section>`
      : '';

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>AI Use Acknowledgement Report — ${dateStr}</title>
<style>
  *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Georgia,'Times New Roman',serif;font-size:11pt;color:#1a1a1a;background:#fff}
  .page{max-width:780px;margin:0 auto;padding:48px}
  h1{font-size:20pt;font-weight:700;margin-bottom:4px}
  h2{font-size:11pt;font-weight:700;text-transform:uppercase;letter-spacing:.06em;border-bottom:1px solid #ccc;padding-bottom:4px;margin-bottom:12px}
  .subtitle{font-size:10pt;color:#555;margin-bottom:32px}
  .section{margin-bottom:28px}
  .meta-grid{display:grid;grid-template-columns:160px 1fr;gap:5px 12px;font-size:10.5pt}
  .meta-grid .key{color:#555}
  .declaration{background:#f6f4f0;border-left:3px solid #555;padding:14px 18px;font-size:10.5pt;line-height:1.65;margin-bottom:10px}
  .formula{background:#f0ede8;border:1px dashed #bbb;padding:12px 16px;font-size:10pt;font-style:italic;line-height:1.65}
  .turn{margin-bottom:12px;padding:12px 14px;border:1px solid #ddd;page-break-inside:avoid}
  .turn--user{background:#fafafa;border-left:3px solid #888}
  .turn--ai{background:#f6f4f0;border-left:3px solid #333}
  .turn-label{font-size:8pt;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:#555;margin-bottom:6px}
  .turn-body{font-size:10.5pt;line-height:1.6;white-space:pre-wrap}
  .turn-sources{margin-top:8px;font-size:9pt;color:#666;font-style:italic}
  ul{padding-left:1.5em}li{margin-bottom:4px;font-size:10.5pt}
  ol{padding-left:1.5em}
  .footer{margin-top:36px;padding-top:12px;border-top:1px solid #ccc;font-size:9pt;color:#777;text-align:center}
  @media print{
    .page{padding:24px 32px}
    .no-print{display:none}
  }
</style>
</head>
<body>
<div class="page">
  <h1>AI Use Acknowledgement Report</h1>
  <p class="subtitle">Generated ${dateStr} at ${timeStr}&ensp;·&ensp;Hoot AI Tutoring Assistant</p>

  <section class="section">
    <h2>Session Details</h2>
    <div class="meta-grid">
      <span class="key">Date:</span><span>${dateStr}</span>
      <span class="key">Student:</span><span>${esc(session?.user_email || '—')}</span>
      <span class="key">Subject / Class:</span><span>${esc(subject)}</span>
      <span class="key">AI Tool:</span><span>Hoot AI Tutoring Assistant</span>
      <span class="key">Total Interactions:</span><span>${userTurns.length} prompt${userTurns.length !== 1 ? 's' : ''}</span>
      <span class="key">Session ID:</span><span>${esc(chatId)}</span>
    </div>
  </section>

  <section class="section">
    <h2>Declaration of AI Use</h2>
    <div class="declaration">
      I used <strong>Hoot</strong> (an AI tutoring assistant) to assist with
      understanding course material related to <strong>${esc(subject)}</strong>. This session consisted of
      <strong>${userTurns.length} interaction${userTurns.length !== 1 ? 's' : ''}</strong>. I reviewed all
      AI-generated responses critically and used them to support my own understanding. All final work submitted
      represents my own conclusions and analysis.
    </div>
    <div class="formula">
      <strong>Monash acknowledgement statement:</strong><br>
      I used <em>Hoot AI</em> to <em>seek explanations and worked examples for ${esc(subject)}</em>
      (${userTurns.length} iteration${userTurns.length !== 1 ? 's' : ''}). I modified the outputs by
      <em>critically reviewing responses, cross-referencing with course materials, and forming my own conclusions</em>.
    </div>
  </section>

  <section class="section">
    <h2>Prompts Submitted (${userTurns.length})</h2>
    <ol>${userTurns.map((m) => `<li style="margin-bottom:6px">${esc(promptText(m))}</li>`).join('')}</ol>
  </section>

  <section class="section">
    <h2>Full Conversation Log</h2>
    ${turnsHtml}
  </section>

  ${citationsHtml}

  <section class="section">
    <h2>How AI Output Was Used</h2>
    <p style="font-size:10.5pt;line-height:1.65">
      The AI responses were used as a learning aid to better understand course concepts. Responses were read
      critically and compared against textbook material. Any information used in submitted work was independently
      verified and expressed in my own words.
    </p>
    <p style="margin-top:10px;font-size:9.5pt;color:#666;font-style:italic">
      You may expand this section to describe specifically how you incorporated or adapted the AI&apos;s responses
      in your submitted work, as required by your Chief Examiner.
    </p>
  </section>

  <div class="footer">
    Automatically generated by Hoot on ${dateStr}&ensp;·&ensp;Session ID: ${esc(chatId)}<br>
    This report is intended to support academic integrity declarations in accordance with your institution&apos;s AI use policy.
  </div>
</div>
<script>window.addEventListener('load', () => window.print());</script>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const tab = window.open(url, '_blank');
    if (!tab) alert('Please allow pop-ups for this site to open the report.');
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
  };

  if (!authReady) {
    return <BootScreen />;
  }

  if (!SUPABASE_AUTH_ENABLED) {
    return (
      <main className="entry">
        <AuthBrand />
        <div className="notice" data-tone="danger" role="alert">Hoot isn&apos;t fully set up yet. Please contact your administrator.</div>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="entry">
        <AuthBrand />
        <SignInForm
          email={email}
          password={password}
          onEmailChange={setEmail}
          onPasswordChange={setPassword}
          onSubmit={handleSignIn}
          onSignUp={handleSignUp}
          loading={authLoading}
          error={authError}
          notice={authNotice}
          footer={<p className="t-small entry__foot">Joining a class? Use the invite link from your instructor.</p>}
        />
      </main>
    );
  }

  // Apollo-only deployments never render the Hoot chat: signed-in users are
  // being redirected to /apollo by the effect above — show the boot screen
  // instead of flashing the chat UI.
  if (APOLLO_ONLY) {
    return <BootScreen />;
  }

  const waiting = loading && !messages[messages.length - 1]?.content;
  const liveStatus = waiting ? (loadingStatus || 'Thinking…').replaceAll('...', '…') : '';
  const goApollo = () => router.push(`/apollo?class=${selectedClassId}`);

  const topBar = (
    <TopBar
      brand="Hoot"
      leading={
        <button
          type="button"
          className="icon-btn"
          aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'}
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen((o) => !o)}
        >
          <PanelLeft size={18} aria-hidden="true" />
        </button>
      }
    >
      <AppMenu
        app="Hoot"
        accountLabel={accountLabel}
        onSignOut={handleSignOut}
        onGenerateReport={generateReport}
      />
    </TopBar>
  );

  const rail = (
    <HootHistoryRail
      classes={classOptions}
      chats={chatList}
      currentClassId={selectedClassId}
      currentChatId={chatId}
      view={view}
      loading={chatListLoading}
      classesLoading={classesLoading}
      loadingChatId={loadingChatId}
      onNewChat={handleNewChat}
      onOpenChats={handleOpenChats}
      onOpenCourses={handleOpenCourses}
      onTeachApollo={selectedClassId != null ? goApollo : undefined}
      onSelectClass={handleSelectClass}
      onLoadChat={(id) => {
        if (selectedClassId != null) void handleLoadChat(id, selectedClassId);
      }}
      onDeleteChat={(id) => {
        void handleDeleteChat(id);
      }}
    />
  );

  const chatCounts = new Map<number, number>();
  for (const c of chatList) chatCounts.set(c.search_space_id, (chatCounts.get(c.search_space_id) ?? 0) + 1);

  const lastAssistantIdx = (() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) if (messages[i].role === 'assistant') return i;
    return -1;
  })();

  return (
    <HootShell
      topBar={topBar}
      rail={rail}
      railOpen={sidebarOpen}
      onCloseRail={() => setSidebarOpen(false)}
      scrollerRef={scrollerRef}
      onScroll={onScrollerScroll}
      overlay={<JumpToLatest visible={showJump && messages.length > 0} onJump={jumpToLatest} />}
      dock={view !== 'chat' ? undefined : (
        <>
          <AnimatePresence initial={false}>
            {formError && (
              <motion.div key="form-error" className="hoot-dock__notice" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: DUR.fold, ease: EASE.std }}>
                <Notice tone="danger" role="alert">{formError}</Notice>
              </motion.div>
            )}
          </AnimatePresence>
          {/* Temporarily removed — kept for a possible future re-add. The
              "Teach Apollo what you just learned" hand-off from a chat into an
              Apollo session. Its handler and state (startApollo / apolloStarting, using
              startSessionFromHoot) were removed as unused; restore them from git history first:
          {messages.length > 0 && (
            <button onClick={startApollo} disabled={apolloStarting} className="link link--chrome" type="button">
              {apolloStarting ? 'Starting…' : 'Teach Apollo what you just learned'}
            </button>
          )}
          */}
          <HootComposer
            composerRef={composerRef}
            work={work}
            sketchRef={sketchRef}
            speechRef={speechRef}
            courseId={selectedClassId}
            speechAvailable={speechAvailable}
            onSend={sendComposer}
            busy={loading}
            blocked={selectedClassId == null}
            attachments={attachments}
            onAddFiles={addFiles}
            onRemoveAttachment={removeAttachment}
            placeholder={selectedClassObj?.name ? `Ask anything about ${selectedClassObj.name}…` : undefined}
          />
        </>
      )}
    >
      {classesError && (
        <div className="hoot-empty">
          <Notice tone="danger" role="alert">{classesError}</Notice>
        </div>
      )}
      {view === 'courses' && !classesError && (
        <HootCourses
          classes={classOptions}
          chatCounts={chatCounts}
          currentClassId={selectedClassId}
          loading={classesLoading}
          onSelect={handleSelectClass}
          onOpenChats={handleOpenChats}
        />
      )}
      {view === 'chats' && !classesError && (
        <HootChats
          classes={classOptions}
          chats={chatList}
          filterClassId={chatsFilter}
          onFilterChange={setChatsFilter}
          currentChatId={chatId}
          loading={chatListLoading || classesLoading}
          loadingChatId={loadingChatId}
          onLoadChat={(id, classId) => {
            void handleLoadChat(id, classId);
          }}
        />
      )}
      {view === 'chat' && messages.length === 0 && !classesError && !classesLoading && !loadingChatId && (
        <div className="hoot-empty">
          <Owl pose="wave" size="lg" />
          <h1 className="t-display hoot-empty__title">What are we learning today?</h1>
          <p className="t-lead hoot-empty__lead">Ask anything about your course — Hoot answers from your actual class materials, with citations.</p>
          <div className="hoot-empty__actions">
            <button type="button" className="link link--ui link--strong" onClick={({ currentTarget }) => void sketchRef.current?.open(currentTarget)}>Sketch it</button>
            {speechAvailable && selectedClassId !== null && <button type="button" className="link link--ui link--strong" onClick={() => speechRef.current?.talk()}>Talk it through</button>}
          </div>
        </div>
      )}
      {view === 'chat' && messages.length > 0 && <h1 className="sr-only">Chat about {selectedClassObj?.name ?? 'your course'}</h1>}
      {view === 'chat' && <Transcript conversationKey={chatId || 'new'} status={liveStatus}>
        {messages.map((m, idx) => {
          const isLast = idx === messages.length - 1;
          if (m.role === 'user') {
            const sketch = m.work?.draft?.sketch;
            return (
              <Turn key={m.id} speaker="student" label="You">
                {m.work && <SentWork work={m.work} />}
                {m.content && <MathMarkdown kind="plain">{m.content}</MathMarkdown>}
                <TurnImages attachments={m.attachments ?? []} />
                {sketch && (
                  <div className="turn__actions">
                    <button type="button" className="link link--ui" onClick={({ currentTarget }) => void replaceDraft(() => continueFrom(sketch, currentTarget))}>Continue sketch</button>
                  </div>
                )}
              </Turn>
            );
          }
          const isWait = isLast && waiting && !m.content;
          // Empty-placeholder rule (unchanged): an empty assistant message renders nothing unless it is the live wait.
          if (!isWait && !m.content && !m.attachments?.length && !m.reading) return null;
          const sent = messages[idx - 1]?.work?.draft;
          const streaming = isLast && loading;
          const owl =
            idx === lastAssistantIdx ? (
              <Owl pose={isWait ? 'flying' : 'stand'} size="sm" flight="turn" className="turn__owl" />
            ) : null;
          const errored = !streaming && isErrorContent(m.content);
          return (
            <Turn key={m.id} speaker="hoot" label="Hoot" owl={owl} busy={streaming}>
              {m.reading && (
                <ReadingCard
                  reading={m.reading}
                  actions={sent ? {
                    busy: loading,
                    onCorrecting: () => { followRef.current = false; },
                    onUse: (confirmed) => void send(sent, confirmed, () => {}),
                    onEditAndResend: () => void replaceDraft(() => compose(sent)),
                  } : null}
                />
              )}
              <AnimatePresence mode="popLayout" initial={false}>
                {isWait ? (
                  <motion.div key="wait" exit={{ y: '-100%', opacity: 0 }} transition={{ duration: 0.2, ease: EASE.out }}>
                    <HootThinking message={loadingStatus || 'Thinking…'} stages={waitStages} work={Boolean(messages[idx - 1]?.work)} />
                  </motion.div>
                ) : errored ? (
                  <motion.div key="error" initial={m.reading ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} transition={{ duration: DUR.fold }}>
                    <Notice tone="danger" role="alert" fold={!m.reading}>{m.reading ? m.content.replace(/^\[error\] /, '') : m.content}</Notice>
                  </motion.div>
                ) : (
                  <motion.div key="answer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
                    <MathMarkdown kind="model" streaming={streaming} notes={!SHOW_PREVIEWS}>{parseAnswer(m.content).answerText}</MathMarkdown>
                  </motion.div>
                )}
              </AnimatePresence>
              <AnimatePresence initial={false}>
                {streaming && !isWait && waitStages.length > 0 && (
                  <motion.div key="trail" className="hoot-answer__trail" aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} transition={{ duration: DUR.swap }}>
                    <StageTrail stages={waitStages} />
                  </motion.div>
                )}
                {!streaming && m.unsaved && (
                  <div key="unsaved" className="turn__unsaved">
                    <Notice role="status" fold={false}>
                      {messages[idx - 1]?.work?.sketch
                        ? <>Your sketch couldn&apos;t be saved with this chat. It won&apos;t be here when you open the chat again.</>
                        : <>Your words are saved with this chat, but not when you said them or what Hoot read.</>}
                    </Notice>
                  </div>
                )}
                {!streaming && SHOW_PREVIEWS && (
                  <motion.div key="sources" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} transition={{ duration: DUR.fold }}>
                    <SourceNotes text={parseAnswer(m.content).answerText} citations={Array.isArray(m.citations) ? m.citations : []} linkable />
                  </motion.div>
                )}
              </AnimatePresence>
            </Turn>
          );
        })}
        {held.map((turn) => (
          <HeldTurn
            key={turn.id}
            held={turn}
            busy={loading}
            onEdit={() => void replaceDraft(() => { release(turn); compose(turn.draft); })}
            onSendAgain={() => void send(turn.draft, null, () => release(turn))}
            onDelete={() => { release(turn); sketchRef.current?.focusComposer(); }}
          />
        ))}
      </Transcript>}
    </HootShell>
  );
}
