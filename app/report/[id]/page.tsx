"use client";

import { useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import MathMarkdown from '@/components/MathMarkdown';
import { TopBar } from '@/components/shell/TopBar';
import { Menu } from '@/components/ui/Menu';
import { Ellipsis } from 'lucide-react';
import { RollingLine } from '@/components/wait/RollingLine';
import { WaitLine } from '@/components/wait/WaitLine';
import { Notice } from '@/components/ui/Notice';
import { useParams } from 'next/navigation';
import {
  clearStoredSession,
  ensureActiveSession,
  loadStoredSession,
  saveStoredSession,
  type StoredSession,
} from '../../lib/auth';

type Report = {
  id: string;
  chat_id: string;
  created_at: string;
  style?: string;
  length?: string;
  markdown?: string;
  jsonld?: { evidence?: { truncated?: boolean } } | null;
  model_fingerprint?: string;
  prompt_hashes?: string[];
};

export default function ReportPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [authReady, setAuthReady] = useState(false);
  const [session, setSession] = useState<StoredSession | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [data, setData] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copyOk, setCopyOk] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const active = await ensureActiveSession(loadStoredSession());
      if (cancelled) return;
      if (active) {
        saveStoredSession(active);
        setSession(active);
      } else {
        clearStoredSession();
        setSession(null);
      }
      setAuthReady(true);
    })().catch((err: unknown) => {
      if (cancelled) return;
      const msg = err instanceof Error ? err.message : 'Failed to initialize auth session.';
      setAuthError(msg);
      setAuthReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!authReady) return;
    if (!session?.access_token) {
      setError('Sign in is required to view reports.');
      setData(null);
      return;
    }
    setError(null);
    let alive = true;
    (async () => {
      try {
        const resp = await fetch(`/api/reports/ai-use/${id}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const j = (await resp.json()) as Report;
        if (alive) setData(j);
      } catch (e: unknown) {
        if (alive) {
          const message = e instanceof Error ? e.message : 'Failed to load';
          setError(message);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [authReady, id, session?.access_token]);

  const truncated = Boolean(data?.jsonld?.evidence?.truncated);
  const modelNames = data?.model_fingerprint || 'unknown';

  const onCopy = async () => {
    if (!data?.markdown) return;
    await navigator.clipboard.writeText(data.markdown);
    setCopyOk(true);
    setTimeout(() => setCopyOk(false), 1500);
  };

  const downloadMd = () => {
    if (!data?.markdown) return;
    const blob = new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ai-use-report-${id}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ai-use-report-${id}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const exportPdf = async () => {
    setExportError(null);
    if (!session?.access_token) {
      setExportError('Sign in is required to export reports.');
      return;
    }
    try {
      const resp = await fetch(`/api/reports/ai-use/${id}/pdf`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => '');
        setExportError(`Export failed (HTTP ${resp.status})${txt ? `: ${txt}` : ''}`);
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ai-use-report-${id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError('Export failed');
    }
  };

  const created = data?.created_at ? formatCreated(data.created_at) : undefined;
  const anchors = data?.markdown && /\(#turn-\d+\)/i.test(data.markdown)
    ? [...new Set(Array.from(data.markdown.matchAll(/\(#(turn-[^)]+)\)/g)).map((m) => m[1]))].slice(0, 12)
    : [];

  return (
    <div className="shell report-viewer">
      <div className="main">
      <TopBar brand="Hoot">
        {/* DESIGN.md 4.4: below 680px the four actions collapse into the ⋯ menu. */}
        <span className="topbar__desktop topbar__actions">
          <button onClick={onCopy} className="link link--chrome" type="button">
            <RollingLine text={copyOk ? 'Copied' : 'Copy'} />
          </button>
          <button onClick={downloadMd} className="link link--chrome" type="button">
            Download .md
          </button>
          <button onClick={downloadJson} className="link link--chrome" type="button">
            Download .json
          </button>
          <button onClick={exportPdf} className="btn btn--sm" type="button">
            Export PDF
          </button>
        </span>
        <span className="topbar__mobile">
          <Menu
            label="Report actions"
            trigger={<Ellipsis size={18} aria-hidden="true" />}
            items={[
              { id: 'copy', label: copyOk ? 'Copied' : 'Copy', onSelect: () => void onCopy() },
              { id: 'md', label: 'Download .md', onSelect: downloadMd },
              { id: 'json', label: 'Download .json', onSelect: downloadJson },
              { id: 'pdf', label: 'Export PDF', groupStart: true, onSelect: () => void exportPdf() },
            ]}
          />
        </span>
      </TopBar>
      <div className="scroller">
      <main className="folio report-viewer__page">
        <h1 className="t-display"><span className="fwn">AI-use </span>report</h1>

        <AnimatePresence initial={false}>
          {authError && (
            <Notice key="auth" tone="danger" role="alert">{authError}</Notice>
          )}
          {exportError && (
            <Notice key="export" tone="danger" role="alert">{exportError}</Notice>
          )}
          {truncated && (
            <Notice key="truncated" tone="warning" role="status">
              Warning: This report was generated from a truncated chat; some context may be missing.
            </Notice>
          )}
          {error && <Notice key="error" tone="danger" role="alert">{error}</Notice>}
        </AnimatePresence>
        {!data && !error && (
          <WaitLine text={authReady ? 'Loading…' : 'Checking session…'} />
        )}

        {data?.markdown && (
          <article className="report-viewer__body">
            <MathMarkdown kind="model" cite={false}>{data.markdown}</MathMarkdown>
          </article>
        )}

        <section className="report-viewer__log" aria-labelledby="prompts-log">
          <h2 id="prompts-log" className="t-h2"><span className="fwn">Prompts </span>log</h2>
          {anchors.length ? (
            <ul className="report-viewer__anchors">
              {anchors.map((anc) => (
                <li key={anc}>
                  <a className="link" href={`#${anc}`}>{anc}</a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-small">No inline turn anchors found.</p>
          )}
        </section>

        <section className="band report-viewer__colophon" aria-label="Report metadata">
          <dl className="rows">
            <div className="row"><dt className="row__label">Chat ID</dt><dd className="row__body">{data?.chat_id}</dd></div>
            <div className="row"><dt className="row__label">Created</dt><dd className="row__body">{created}</dd></div>
            <div className="row"><dt className="row__label">Models</dt><dd className="row__body">{modelNames}</dd></div>
            <div className="row">
              <dt className="row__label">Prompt hashes</dt>
              <dd className="row__body">{data?.prompt_hashes?.length ? data.prompt_hashes.join(', ') : '—'}</dd>
            </div>
          </dl>
        </section>
      </main>
      </div>
      </div>
    </div>
  );
}

function formatCreated(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
