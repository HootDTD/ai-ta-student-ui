"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import MathMarkdown from '@/components/MathMarkdown';
import { TopBar } from '@/components/shell/TopBar';
import { Notice } from '@/components/ui/Notice';
import { externalSourceUrl } from '@/lib/text/citations';
import { citedChunkIds, graphFrameUrl, siteName, splitAtGraph } from '@/lib/source/section';
import { withTextFragment } from '@/lib/source/textFragment';
import {
  authHeaders,
  clearStoredSession,
  ensureActiveSession,
  loadStoredSession,
  saveStoredSession,
} from '../../lib/auth';

/** What `CitationChip` puts in the URL: the document in the query, the cited chunk ids and the label in the hash. */
type SectionRequest = { docId: number; cited: number[]; title: string };

type SectionChunk = {
  id: number;
  heading: string;
  text: string;
  figure_id: string | null;
  graph_url: string | null;
  graph_title: string | null;
};

type SectionView = {
  doc_id: number;
  title: string;
  section: string | null;
  source_url: string | null;
  source_name: string | null;
  chapter_label: string | null;
  chapter_title: string | null;
  chunks: SectionChunk[];
};

function readRequest(): SectionRequest | null {
  const docId = Number(new URLSearchParams(window.location.search).get('doc_id'));
  if (!Number.isInteger(docId) || docId <= 0) return null;
  const hash = new URLSearchParams(window.location.hash.slice(1));
  return { docId, cited: citedChunkIds(hash.get('c')), title: hash.get('t') || 'Course material' };
}

async function loadSection(docId: number): Promise<SectionView> {
  const session = loadStoredSession();
  const res = await fetch(`/api/materials/section?doc_id=${docId}`, {
    headers: authHeaders(session?.access_token) as Record<string, string>,
    cache: 'no-store',
  });
  if (res.status === 404) throw new Error('This section is no longer available.');
  if (res.status === 401 || res.status === 403) throw new Error('You do not have access to this course material.');
  if (!res.ok) throw new Error(`Could not open the source (HTTP ${res.status}).`);
  return (await res.json()) as SectionView;
}

/** `/source/section`: a web-sourced textbook section as Hoot stored it, with the passages the answer drew on
 *  highlighted, and a link out to the same passage on the original page. Opened in a new tab by `CitationChip`. */
export default function SectionSourcePage() {
  const [req, setReq] = useState<SectionRequest | null>(null);
  const [view, setView] = useState<SectionView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const firstCitedRef = useRef<HTMLElement | null>(null);
  const landed = useRef(false);

  useEffect(() => {
    let alive = true;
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
      const loaded = await loadSection(r.docId);
      if (!alive) return;
      document.title = `${loaded.title} · Hoot`;
      setView(loaded);
    })().catch((e: unknown) => {
      if (alive) setError(e instanceof Error ? e.message : 'Could not open the source.');
    });
    return () => { alive = false; };
  }, []);

  const citedIds = useMemo(() => new Set(req?.cited ?? []), [req]);
  const chunks = useMemo(() => view?.chunks ?? [], [view]);
  const citedChunks = useMemo(() => chunks.filter((c) => citedIds.has(c.id)), [chunks, citedIds]);
  const found = citedIds.size ? citedChunks.length > 0 : null;
  const firstCitedId = citedChunks[0]?.id ?? null;

  // The original page, opened at the same passage where the browser can find it there.
  const original = useMemo(() => {
    const url = externalSourceUrl(view?.source_url);
    return url ? withTextFragment(url, citedChunks.map((c) => c.text)) : null;
  }, [view, citedChunks]);

  // Land on the first cited passage once it is on the page.
  useEffect(() => {
    if (!view || landed.current) return;
    landed.current = true;
    firstCitedRef.current?.scrollIntoView({ block: 'center' });
    firstCitedRef.current?.focus({ preventScroll: true });
  }, [view]);

  // Scroll and move focus, so the button does something for keyboard and screen-reader users too.
  const backToPassage = () => {
    firstCitedRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    firstCitedRef.current?.focus({ preventScroll: true });
  };

  const chapter = [view?.chapter_label, view?.chapter_title].filter(Boolean).join(': ');
  const site = siteName(original);

  return (
    <div className="shell source-viewer section-viewer">
      <div className="main">
        <TopBar brand="Hoot">
          {found && (
            <button type="button" className="link link--chrome" onClick={backToPassage}>
              Back to highlight
            </button>
          )}
          {original && (
            // A real link, clicked by the reader: browsers only honour a text fragment on a user-activated navigation.
            <a className="btn btn--sm" href={original} target="_blank" rel="noopener noreferrer">
              Open original page
            </a>
          )}
        </TopBar>
        <div className="scroller">
          <main className="source-viewer__page">
            <header className="source-viewer__head">
              <p className="t-label">
                {view?.section ? `Cited: §${view.section}` : 'Course material'}
                {chapter && ` · ${chapter}`}
              </p>
              <h1 className="t-h2">{view?.title ?? req?.title ?? 'Course material'}</h1>
              {view?.source_name && (
                <p className="t-label">
                  From {view.source_name}{site && ` · ${site}`}
                </p>
              )}
              {found && (
                <p className="t-label source-viewer__legend">
                  <span className="source-viewer__swatch" aria-hidden="true" /> Highlighted: the passages closest to your question
                </p>
              )}
            </header>
            <AnimatePresence initial={false}>
              {error && <Notice key="error" tone="danger" role="alert">{error}</Notice>}
              {found === false && view && (
                <Notice key="missed" role="status">
                  The cited passage could not be located in this section (it may have been updated since), so nothing is highlighted.
                </Notice>
              )}
            </AnimatePresence>
            <article className="section-viewer__body" aria-busy={!view && !error}>
              {view && !chunks.length && <p className="t-label">This section has no stored text.</p>}
              {chunks.map((chunk, i) => {
                const cited = citedIds.has(chunk.id);
                const graph = externalSourceUrl(chunk.graph_url);
                const frame = graphFrameUrl(chunk.graph_url, view?.source_url);
                const graphName = `Interactive graph${chunk.graph_title ? `: ${chunk.graph_title}` : ''}`;
                const [before, after] = graph ? splitAtGraph(chunk.text, chunk.graph_title) : [chunk.text, ''];
                return (
                  <section
                    key={chunk.id}
                    ref={chunk.id === firstCitedId ? (el) => { firstCitedRef.current = el; } : undefined}
                    className={cited ? 'section-viewer__chunk section-viewer__chunk--cited' : 'section-viewer__chunk'}
                    aria-label={cited ? 'Cited passage' : undefined}
                    tabIndex={chunk.id === firstCitedId ? -1 : undefined}
                  >
                    {chunk.heading && chunk.heading !== chunks[i - 1]?.heading && (
                      <h2 className="t-h3 section-viewer__heading">{chunk.heading}</h2>
                    )}
                    {before && <MathMarkdown cite={false} notes={false}>{before}</MathMarkdown>}
                    {frame && (
                      <figure className="section-viewer__graph">
                        {/* The textbook's own graph page, live: sliders and all. Only ever the section's own site
                            over https (graphFrameUrl), sandboxed to that origin, sent no referrer, and loaded only
                            when scrolled near. */}
                        <iframe
                          src={frame}
                          title={graphName}
                          loading="lazy"
                          sandbox="allow-scripts allow-same-origin"
                          referrerPolicy="no-referrer"
                        />
                        <figcaption className="t-label">{graphName}</figcaption>
                      </figure>
                    )}
                    {graph && !frame && (
                      <p className="section-viewer__graph">
                        <a className="link link--chrome" href={graph} target="_blank" rel="noopener noreferrer">
                          Open {graphName.toLowerCase()}
                        </a>
                      </p>
                    )}
                    {after && <MathMarkdown cite={false} notes={false}>{after}</MathMarkdown>}
                  </section>
                );
              })}
            </article>
          </main>
        </div>
      </div>
    </div>
  );
}
