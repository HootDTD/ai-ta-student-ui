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

/** `/source`: one page of a cited PDF, with the passages the answer drew on highlighted. Opened in a new tab by `CitationChip`. */
export default function SourcePage() {
  const [req, setReq] = useState<SourceRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(1);
  // The page the passage was actually found on, when it is not the cited one.
  const [foundOn, setFoundOn] = useState<number | null>(null);
  const [searched, setSearched] = useState(false);
  const [marks, setMarks] = useState<Mark[]>([]);
  // The page `marks` belong to, once its highlights are computed.
  const [painted, setPainted] = useState<number | null>(null);
  const [width, setWidth] = useState(0);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const firstMarkRef = useRef<HTMLSpanElement>(null);
  const taskRef = useRef<RenderTask | null>(null);
  const genRef = useRef(0);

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
      let target = cited;
      // Page numbers come from ingestion and can be off by one against the
      // file, and a passage can start on the page before or run onto the next.
      for (const n of [cited, cited + 1, cited - 1]) {
        if (n < 1 || n > loaded.numPages) continue;
        if ((await pageRects(loaded, n, r.excerpts)).length) { target = n; break; }
      }
      if (!alive) return;
      setFoundOn(target !== cited ? target : null);
      setPageNum(target);
      setDoc(loaded);
      setSearched(true);
    })().catch((e: unknown) => {
      if (alive) setError(e instanceof Error ? e.message : 'Could not open the source.');
    });
    return () => {
      alive = false;
      void loading?.destroy();
    };
  }, []);

  // Fit the page to the column, re-rendering when the column changes width.
  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    // The sheet's 1px border sits outside the canvas, so the page is drawn 2px
    // narrower than the frame; drawn at the frame's full width it would widen
    // the frame, fire this observer again, and zoom in forever.
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(0, Math.floor(entry.contentRect.width) - 2)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const render = useCallback(async (d: PDFDocumentProxy, n: number, cssWidth: number, excerpts: string[]) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // Only the newest render may touch the canvas: cancel the one in flight
    // and let it settle, since pdf.js refuses two renders on one canvas.
    const gen = ++genRef.current;
    const prev = taskRef.current;
    if (prev) {
      prev.cancel();
      await prev.promise.catch(() => {});
    }
    const page = await d.getPage(n);
    if (gen !== genRef.current) return;
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: cssWidth / base.width });
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);
    setSize({ w: viewport.width, h: viewport.height });
    const task = page.render({ canvas, viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
    taskRef.current = task;
    try {
      await task.promise;
    } catch {
      return;   // cancelled by a newer render
    }
    const rects = await pageRects(d, n, excerpts);
    if (gen !== genRef.current) return;
    setMarks(rects.map((r) => {
      const [x1, y1] = viewport.convertToViewportPoint(r[0], r[1]) as [number, number];
      const [x2, y2] = viewport.convertToViewportPoint(r[2], r[3]) as [number, number];
      return { left: Math.min(x1, x2), top: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) };
    }));
    setPainted(n);
  }, []);

  useEffect(() => {
    if (!doc || !width || !req) return;
    setMarks([]);
    setPainted(null);
    void render(doc, pageNum, width, req.excerpts);
  }, [doc, pageNum, width, req, render]);

  // Bring the first highlight into view once it is painted.
  useEffect(() => {
    firstMarkRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [marks]);

  const openOriginal = async () => {
    if (!req) return;
    const win = window.open('about:blank', '_blank');
    try {
      const url = await mintFileUrl(req.query);
      if (win) win.location.replace(`${url}#page=${pageNum}`);
    } catch {
      win?.close();
    }
  };

  const total = doc?.numPages ?? 0;
  const cited = req?.page ?? null;
  const missed = searched && !!req?.excerpts.length && painted === pageNum && !marks.length && pageNum === (foundOn ?? cited ?? 1);

  return (
    <div className="shell source-viewer">
      <div className="main">
        <TopBar brand="Hoot">
          <button type="button" className="link link--chrome" disabled={!doc || pageNum <= 1} onClick={() => setPageNum((n) => n - 1)}>
            Previous page
          </button>
          <button type="button" className="link link--chrome" disabled={!doc || pageNum >= total} onClick={() => setPageNum((n) => n + 1)}>
            Next page
          </button>
          <button type="button" className="btn btn--sm" disabled={!req} onClick={() => void openOriginal()}>
            Open PDF
          </button>
        </TopBar>
        <div className="scroller">
          <main className="source-viewer__page">
            <header className="source-viewer__head">
              <p className="t-label">
                {doc ? `Page ${pageNum} of ${total}` : 'Course material'}
                {cited && pageNum !== cited && ` · cited as p. ${cited}`}
              </p>
              <h1 className="t-h2">{req?.title ?? 'Course material'}</h1>
            </header>
            <AnimatePresence initial={false}>
              {error && <Notice key="error" tone="danger" role="alert">{error}</Notice>}
              {missed && (
                <Notice key="missed" role="status">
                  The exact passage could not be located on this page, so nothing is highlighted. The answer cited this page.
                </Notice>
              )}
            </AnimatePresence>
            <div ref={frameRef} className="source-viewer__frame" aria-busy={!doc && !error}>
              <div className="source-viewer__sheet" style={size ? { width: size.w, height: size.h } : undefined} hidden={!doc}>
                <canvas ref={canvasRef} style={size ? { width: size.w, height: size.h } : undefined} />
                {marks.map((m, i) => (
                  <span key={i} ref={i === 0 ? firstMarkRef : undefined} className="source-viewer__mark" style={m} aria-hidden="true" />
                ))}
              </div>
            </div>
            {marks.length > 0 && (
              <p className="t-label source-viewer__legend">
                <span className="source-viewer__swatch" aria-hidden="true" /> The passage the answer drew on
              </p>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
