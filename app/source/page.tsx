"use client";

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { TextItem } from 'pdfjs-dist/types/src/display/api';
import { TopBar } from '@/components/shell/TopBar';
import { Notice } from '@/components/ui/Notice';
import { highlightRects, type PdfRect, type TextRun } from '@/lib/source/highlight';
import {
  authHeaders,
  clearStoredSession,
  ensureActiveSession,
  loadStoredSession,
  saveStoredSession,
} from '../lib/auth';

/** What `CitationChip` puts in the URL: the id and page in the query, the excerpts and label in the hash. */
type SourceRequest = { query: string; page: number | null; excerpts: string[]; title: string };

function readRequest(): SourceRequest | null {
  const params = new URLSearchParams(window.location.search);
  const upload = params.get('upload_id');
  const doc = params.get('doc_id');
  const query = upload ? `upload_id=${encodeURIComponent(upload)}` : doc ? `doc_id=${encodeURIComponent(doc)}` : null;
  if (!query) return null;
  const pageNum = Number(params.get('page'));
  const hash = new URLSearchParams(window.location.hash.slice(1));
  let excerpts: string[] = [];
  try {
    const parsed: unknown = JSON.parse(hash.get('q') || '[]');
    if (Array.isArray(parsed)) excerpts = parsed.filter((x): x is string => typeof x === 'string' && x.trim() !== '');
  } catch { /* a hand-edited hash: open the page unhighlighted */ }
  return { query, page: Number.isInteger(pageNum) && pageNum > 0 ? pageNum : null, excerpts, title: hash.get('t') || 'Course material' };
}

async function mintFileUrl(query: string): Promise<string> {
  const session = loadStoredSession();
  const res = await fetch(`/api/materials/file-url?${query}`, {
    headers: authHeaders(session?.access_token) as Record<string, string>,
    cache: 'no-store',
  });
  if (res.status === 404) throw new Error('This material has no stored source file.');
  if (!res.ok) throw new Error(`Could not open the source (HTTP ${res.status}).`);
  const body = (await res.json()) as { url?: string };
  if (!body.url) throw new Error('Could not open the source.');
  return body.url;
}

async function pageRects(doc: PDFDocumentProxy, n: number, excerpts: string[]): Promise<PdfRect[]> {
  if (!excerpts.length) return [];
  const page = await doc.getPage(n);
  const content = await page.getTextContent();
  const runs = content.items.filter((it): it is TextItem => 'str' in it) as TextRun[];
  return highlightRects(runs, excerpts);
}

type Mark = { left: number; top: number; width: number; height: number };
type Size = { w: number; h: number };   // a page's size in PDF units at scale 1

// Pages within this distance of the viewport are drawn; the rest are sized
// placeholders, so an 800-page textbook costs a handful of canvases.
const NEAR_MARGIN = '1600px 0px';

type PageProps = {
  doc: PDFDocumentProxy;
  n: number;
  width: number;
  size: Size;
  near: boolean;
  excerpts: string[];
  onSize: (n: number, size: Size) => void;
  onPainted: (n: number, first: HTMLElement | null) => void;
  register: (n: number, el: HTMLDivElement | null) => void;
};

/** One page of the document: a placeholder at its size, drawn with its highlights while it is near the viewport. */
function PdfPage({ doc, n, width, size, near, excerpts, onSize, onPainted, register }: PageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const firstMarkRef = useRef<HTMLSpanElement>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const scale = width / size.w;
  const height = Math.round(size.h * scale);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!near || !canvas || !width) return;
    let task: RenderTask | null = null;
    let alive = true;
    (async () => {
      const page = await doc.getPage(n);
      if (!alive) return;
      const base = page.getViewport({ scale: 1 });
      if (Math.abs(base.width - size.w) > 0.5 || Math.abs(base.height - size.h) > 0.5) {
        onSize(n, { w: base.width, h: base.height });   // re-runs this effect at the true size
        return;
      }
      const viewport = page.getViewport({ scale: width / base.width });
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      task = page.render({ canvas, viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
      try {
        await task.promise;
      } catch {
        return;   // cancelled: scrolled away or resized
      }
      const rects = await pageRects(doc, n, excerpts);
      if (!alive) return;
      // A little bleed past the glyphs reads as a highlighter stroke, not a box.
      const pad = 1.5;
      setMarks(rects.map((r) => {
        const [x1, y1] = viewport.convertToViewportPoint(r[0], r[1]) as [number, number];
        const [x2, y2] = viewport.convertToViewportPoint(r[2], r[3]) as [number, number];
        return {
          left: Math.min(x1, x2) - pad,
          top: Math.min(y1, y2) - pad,
          width: Math.abs(x2 - x1) + 2 * pad,
          height: Math.abs(y2 - y1) + 2 * pad,
        };
      }));
    })();
    return () => {
      alive = false;
      task?.cancel();
      // Free the bitmap of a page scrolled far away.
      canvas.width = 0;
      canvas.height = 0;
      setMarks([]);
    };
  }, [doc, n, width, size, near, excerpts, onSize]);

  useEffect(() => {
    if (marks.length) onPainted(n, firstMarkRef.current);
  }, [marks, n, onPainted]);

  return (
    <div ref={(el) => register(n, el)} data-page={n} className="source-viewer__sheet" style={{ width, height }}>
      <canvas ref={canvasRef} style={{ width, height }} aria-label={`Page ${n}`} />
      {marks.map((m, i) => (
        <span key={i} ref={i === 0 ? firstMarkRef : undefined} className="source-viewer__mark" style={m} aria-hidden="true" />
      ))}
    </div>
  );
}

/** `/source`: the cited PDF as one scrolling document, opened at the cited page with the passages the answer drew on
 *  highlighted. Opened in a new tab by `CitationChip`. */
export default function SourcePage() {
  const [req, setReq] = useState<SourceRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  // The page to open at: the cited page, or the neighbour the passage was found on.
  const [target, setTarget] = useState(1);
  const [found, setFound] = useState<boolean | null>(null);
  const [defaultSize, setDefaultSize] = useState<Size>({ w: 612, h: 792 });
  const [sizes, setSizes] = useState<Record<number, Size>>({});
  const [near, setNear] = useState<Set<number>>(() => new Set());
  const [current, setCurrent] = useState(1);
  const [width, setWidth] = useState(0);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const pageEls = useRef(new Map<number, HTMLDivElement>());
  const observerRef = useRef<IntersectionObserver | null>(null);
  const firstMarkRef = useRef<HTMLElement | null>(null);
  const landed = useRef(false);

  // Load: session, signed URL, document; then find the passage on the cited page or a neighbour.
  useEffect(() => {
    let alive = true;
    let loading: PDFDocumentLoadingTask | null = null;
    (async () => {
      const r = readRequest();
      if (!r) throw new Error('This link does not name a source.');
      setReq(r);
      document.title = `${r.title} · Hoot`;
      const active = await ensureActiveSession(loadStoredSession());
      if (!active) {
        clearStoredSession();
        throw new Error('Sign in to Hoot to view course materials.');
      }
      saveStoredSession(active);
      const url = await mintFileUrl(r.query);
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
      loading = pdfjs.getDocument({ url });
      const loaded = await loading.promise;
      if (!alive) return;
      const cited = r.page && r.page <= loaded.numPages ? r.page : 1;
      let page = cited;
      let hit = false;
      // Page numbers come from ingestion and can be off by one against the
      // file, and a passage can start on the page before or run onto the next.
      for (const n of [cited, cited + 1, cited - 1]) {
        if (n < 1 || n > loaded.numPages) continue;
        if ((await pageRects(loaded, n, r.excerpts)).length) { page = n; hit = true; break; }
      }
      const base = (await loaded.getPage(page)).getViewport({ scale: 1 });
      if (!alive) return;
      setDefaultSize({ w: base.width, h: base.height });
      setTarget(page);
      setCurrent(page);
      setFound(r.excerpts.length ? hit : null);
      setDoc(loaded);
    })().catch((e: unknown) => {
      if (alive) setError(e instanceof Error ? e.message : 'Could not open the source.');
    });
    return () => {
      alive = false;
      void loading?.destroy();
    };
  }, []);

  // Fit pages to the column. The sheet's 1px border sits outside the canvas,
  // so pages are drawn 2px narrower than the frame (else the frame would grow,
  // re-fire this observer, and zoom in forever).
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(0, Math.floor(entry.contentRect.width) - 2)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Track which pages are near the viewport.
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || !doc) return;
    const io = new IntersectionObserver((entries) => {
      setNear((prev) => {
        const next = new Set(prev);
        for (const e of entries) {
          const n = Number((e.target as HTMLElement).dataset.page);
          if (e.isIntersecting) next.add(n); else next.delete(n);
        }
        return next;
      });
    }, { root, rootMargin: NEAR_MARGIN });
    observerRef.current = io;
    pageEls.current.forEach((el) => io.observe(el));
    return () => { io.disconnect(); observerRef.current = null; };
  }, [doc]);

  const register = useCallback((n: number, el: HTMLDivElement | null) => {
    const prev = pageEls.current.get(n);
    if (prev && prev !== el) observerRef.current?.unobserve(prev);
    if (el) { pageEls.current.set(n, el); observerRef.current?.observe(el); }
    else pageEls.current.delete(n);
  }, []);

  const onSize = useCallback((n: number, size: Size) => setSizes((s) => ({ ...s, [n]: size })), []);

  // Open at the target page; once its highlight is painted, centre it.
  useEffect(() => {
    if (!doc || !width || landed.current) return;
    const el = pageEls.current.get(target);
    const root = scrollerRef.current;
    if (el && root) root.scrollTop = el.offsetTop - 16;
    // Without a highlight to centre on, the cited page is the landing spot.
    if (!found) landed.current = true;
  }, [doc, width, target, found]);

  const onPainted = useCallback((n: number, first: HTMLElement | null) => {
    if (n !== target || !first) return;
    firstMarkRef.current = first;
    if (landed.current) return;
    landed.current = true;
    first.scrollIntoView({ block: 'center' });
  }, [target]);

  // "Page N of M" follows the page under the middle of the viewport.
  const onScroll = useCallback(() => {
    const root = scrollerRef.current;
    if (!root || !doc) return;
    const mid = root.scrollTop + root.clientHeight / 2;
    let lo = 1, hi = doc.numPages;
    while (lo < hi) {
      const m = Math.ceil((lo + hi) / 2);
      const el = pageEls.current.get(m);
      if (el && el.offsetTop <= mid) lo = m; else hi = m - 1;
    }
    setCurrent(lo);
  }, [doc]);

  const backToPassage = () => {
    const first = firstMarkRef.current;
    if (first?.isConnected) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
    else pageEls.current.get(target)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const openOriginal = async () => {
    if (!req) return;
    const win = window.open('about:blank', '_blank');
    try {
      const url = await mintFileUrl(req.query);
      if (win) win.location.replace(`${url}#page=${current}`);
    } catch {
      win?.close();
    }
  };

  const total = doc?.numPages ?? 0;
  const cited = req?.page ?? null;
  const pages = doc ? Array.from({ length: total }, (_, i) => i + 1) : [];

  return (
    <div className="shell source-viewer">
      <div className="main">
        <TopBar brand="Hoot">
          {doc && <span className="t-label source-viewer__count">Page {current} of {total}</span>}
          <button type="button" className="link link--chrome" disabled={!doc} onClick={backToPassage}>
            {found ? 'Back to highlight' : 'Back to cited page'}
          </button>
          <button type="button" className="btn btn--sm" disabled={!req} onClick={() => void openOriginal()}>
            Open PDF
          </button>
        </TopBar>
        <div className="scroller" ref={scrollerRef} onScroll={onScroll}>
          <main className="source-viewer__page">
            <header className="source-viewer__head">
              <p className="t-label">
                {cited ? `Cited: p. ${cited}` : 'Course material'}
                {found && target !== cited && ` · passage found on p. ${target}`}
              </p>
              <h1 className="t-h2">{req?.title ?? 'Course material'}</h1>
              {found && (
                <p className="t-label source-viewer__legend">
                  <span className="source-viewer__swatch" aria-hidden="true" /> Highlighted: the passage the answer drew on
                </p>
              )}
            </header>
            <AnimatePresence initial={false}>
              {error && <Notice key="error" tone="danger" role="alert">{error}</Notice>}
              {found === false && (
                <Notice key="missed" role="status">
                  The exact passage could not be located near p. {cited}, so nothing is highlighted. The document opens at the cited page.
                </Notice>
              )}
            </AnimatePresence>
            <div ref={frameRef} className="source-viewer__frame" aria-busy={!doc && !error}>
              {doc && width > 0 && pages.map((n) => (
                <PdfPage
                  key={n}
                  doc={doc}
                  n={n}
                  width={width}
                  size={sizes[n] ?? defaultSize}
                  near={near.has(n)}
                  excerpts={req?.excerpts ?? []}
                  onSize={onSize}
                  onPainted={onPainted}
                  register={register}
                />
              ))}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
