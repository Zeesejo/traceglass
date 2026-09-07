'use client';

import { useState, useEffect } from 'react';
import { flushSync } from 'react-dom';

import { registerReviewTool } from '@/lib/webmcp';
import {
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  CircleHelp,
  FileText,
  FlaskConical,
  GitBranch,
  Code2,
  Layers3,
  Plus,
  ScanLine,
  ShieldCheck,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  baselineReview,
  reportMarkdown,
  verdictLabels,
  type Source,
  type Verdict,
  type Review,
} from '@/lib/engine';
import { demo } from '@/lib/demo';

const initial = baselineReview(demo);
const icons = {
  supported: Check,
  conflict: GitBranch,
  missing: CircleHelp,
  review: ScanLine,
};

export default function Home() {
  const [sources, setSources] = useState<Source[]>(demo.sources);
  const [draft, setDraft] = useState(demo.draft);
  const [review, setReview] = useState(initial);
  const [selected, setSelected] = useState('c2');
  const [editor, setEditor] = useState<
    'draft' | 'source' | 'about' | 'ai' | null
  >(null);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editText, setEditText] = useState('');
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shareMessage, setShareMessage] = useState('');
  const isExample = draft === demo.draft;
  const correctedDemo = demo.draft.replace('42%', '24%');
  const demoSourcesUnchanged =
    JSON.stringify(sources) === JSON.stringify(demo.sources);
  const demoAvailable =
    demoSourcesUnchanged && (isExample || draft === correctedDemo);
  function toggleDemo() {
    const nextDraft = isExample ? correctedDemo : demo.draft;
    const next = baselineReview({ draft: nextDraft, sources: demo.sources });
    setDraft(nextDraft);
    setReview(next);
    setSelected('c2');
    setDirty(false);
    setError('');
  }
  async function shareDemo() {
    const url = 'https://traceglass-zeesejo.zeesejobs.chatgpt.site/';
    try {
      await navigator.clipboard.writeText(url);
      setShareMessage('Demo link copied. Your documents stay private.');
    } catch {
      setShareMessage('Copy this demo link: ' + url);
    }
  }
  useEffect(
    () =>
      registerReviewTool((input, result) => {
        flushSync(() => {
          setSources(input.sources);
          setDraft(input.draft);
          setReview(result);
          setSelected(result.claims[0].id);
          setDirty(false);
          setError('');
        });
      }),
    [],
  );
  const active =
    review.claims.find((c) => c.id === selected) ?? review.claims[0];
  const count = (v: Verdict) =>
    review.claims.filter((c) => c.verdict === v).length;
  const supported = count('supported');
  const openSource = (s?: Source) => {
    setSourceId(s?.id ?? null);
    setEditTitle(s?.title ?? '');
    setEditText(s?.text ?? '');
    setError('');
    setEditor('source');
  };
  function runReview() {
    try {
      const next = baselineReview({ draft, sources });
      setReview(next);
      setSelected(next.claims[0].id);
      setDirty(false);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function saveEdit() {
    if (editor === 'draft') {
      if (!editText.trim() || editText.length > 12000) {
        setError('Add a draft of up to 12,000 characters.');
        return;
      }
      setDraft(editText);
    }
    if (editor === 'source') {
      if (!editText.trim() || editText.length > 30000 || !editTitle.trim()) {
        setError('Add a title and up to 30,000 characters of source text.');
        return;
      }
      if (!sourceId && sources.length >= 8) {
        setError('You can add up to 8 sources.');
        return;
      }
      const next = {
        id: sourceId ?? 's' + Date.now(),
        title: editTitle,
        text: editText,
      };
      setSources(
        sourceId
          ? sources.map((s) => (s.id === sourceId ? next : s))
          : [...sources, next],
      );
    }
    setDirty(true);
    setEditor(null);
    setError('');
  }
  function download() {
    const blob = new Blob([reportMarkdown(review, sources)], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'traceglass-review.md';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function runAI() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ draft, sources }),
        signal: AbortSignal.timeout(180000),
      });
      if (
        response.status === 404 ||
        !response.headers.get('content-type')?.includes('application/json')
      )
        throw new Error(
          'Local AI is available when you run the GitHub project on your computer. See the setup guide below.',
        );
      const body = (await response.json()) as Review & { error?: string };
      if (!response.ok)
        throw new Error(body.error ?? 'The AI review could not complete.');
      if (!Array.isArray(body.claims) || !body.claims.length)
        throw new Error('Invalid review response.');
      setReview(body);
      setSelected(body.claims[0].id);
      setDirty(false);
      setEditor(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="app-shell">
      <header className="topbar">
        <a href="/" className="brand">
          <span className="brand-icon">
            <ScanLine size={22} />
          </span>
          traceglass
        </a>
        <span className="top-description">The AI evidence workbench</span>
        <a
          className="github-link"
          href="https://github.com/Zeesejo/traceglass"
          target="_blank"
          rel="noreferrer"
        >
          <Code2 size={17} />
          <span>View on GitHub</span>
          <ArrowRight size={15} />
        </a>
      </header>
      <div className="page-frame">
        <main id="main">
          <div className="workspace-heading">
            <div>
              <div className="eyebrow">
                <span className="live-dot" /> OPEN SOURCE / HUMAN IN THE LOOP
              </div>
              <h1>Good claims leave a trail.</h1>
              <p>Trace every sentence back to its source. See what holds up.</p>
            </div>
            <Button
              variant="outline"
              className="about-button"
              onClick={() => {
                setError('');
                setEditor('about');
              }}
            >
              <BookOpen size={16} /> How it works
            </Button>
          </div>
          <div className="launch-strip">
            <div>
              <strong>
                {demoAvailable
                  ? isExample
                    ? 'The draft says 42%. The source says 24%.'
                    : 'Now the draft and source both say 24%.'
                  : 'Good claims leave a trail.'}
              </strong>
              <span>
                {demoAvailable
                  ? 'Inspect claim 02 and follow its evidence.'
                  : 'Share the demo so others can inspect their own evidence.'}
              </span>
            </div>
            <div className="launch-actions">
              {demoAvailable && (
                <Button variant="outline" disabled={busy} onClick={toggleDemo}>
                  {isExample ? 'Try the correction' : 'Reset example'}{' '}
                  <ArrowRight size={15} />
                </Button>
              )}
              <Button variant="ghost" onClick={shareDemo}>
                <Share2 size={15} /> Share demo
              </Button>
            </div>
          </div>
          {shareMessage && (
            <output className="share-message" aria-live="polite">
              {shareMessage}
            </output>
          )}
          <div className="workspace-bar">
            <div className="workspace-name">
              <Layers3 size={19} />
              <strong>Evidence workspace</strong>
              <span className="sample-tag">
                {isExample ? 'Editable example' : 'Your workspace'}
              </span>
            </div>
            <div className="toolbar-actions">
              <Button
                variant="ghost"
                onClick={() => {
                  setError('');
                  setEditor('ai');
                }}
              >
                <Sparkles size={16} /> Local AI
              </Button>
              <Button
                variant="outline"
                disabled={dirty || busy}
                onClick={download}
              >
                <ArrowDownToLine size={16} /> Export review
              </Button>
            </div>
          </div>
          <div className="workspace">
            <aside className="sources-panel" aria-label="Source documents">
              <div className="panel-heading">
                <h2>Source library</h2>
                <span className="number-badge">{sources.length}</span>
              </div>
              <p className="muted small">
                Your reference material.
                <br />
                The evidence starts here.
              </p>
              <div className="source-list">
                {sources.map((s, i) => (
                  <button
                    className="source-card"
                    key={s.id}
                    onClick={() => openSource(s)}
                  >
                    <span className="file-icon">
                      <FileText size={20} />
                    </span>
                    <span>
                      <strong>{s.title.split(' · ')[0]}</strong>
                      <small>
                        {s.title.split(' · ')[1] ?? 'Text document'} ·{' '}
                        {s.text.length.toLocaleString()} chars
                      </small>
                    </span>
                    <ChevronRight size={14} />
                    <span className="source-index">
                      S{String(i + 1).padStart(2, '0')}
                    </span>
                  </button>
                ))}
              </div>
              <Button
                className="add-source"
                variant="outline"
                disabled={sources.length >= 8 || busy}
                onClick={() => openSource()}
              >
                <Plus size={16} /> Add source
              </Button>
              <div className="privacy-note">
                <ShieldCheck size={19} />
                <div>
                  <strong>Private by default</strong>
                  <p>
                    Baseline checks run in this browser. Nothing is uploaded or
                    saved.
                  </p>
                </div>
              </div>
              <div className="library-footer">
                <FlaskConical size={16} />
                <span>Fictional pilot data for exploration.</span>
              </div>
            </aside>
            <section className="draft-panel" aria-label="Draft review">
              <div className="panel-heading">
                <h2>The draft</h2>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setEditText(draft);
                    setError('');
                    setEditor('draft');
                  }}
                >
                  Edit draft <ArrowRight size={14} />
                </Button>
              </div>
              <div className="draft-meta">
                <span className="document-dot" />{' '}
                {isExample
                  ? 'WORKWEEK PILOT / RESEARCH SUMMARY'
                  : 'YOUR DOCUMENT / EVIDENCE REVIEW'}
              </div>
              <h3>
                {isExample
                  ? 'Less time. Better work?'
                  : 'Your draft, under the lens.'}
              </h3>
              <p className="reading-hint">
                Select a claim to inspect its evidence.
              </p>
              {dirty ? (
                <div className="dirty-draft">
                  <p className="update-notice">
                    Your inputs changed. Run a check to refresh the review.
                  </p>
                  <div>{draft}</div>
                </div>
              ) : (
                <div className="claims">
                  {review.claims.map((c, i) => {
                    const Icon = icons[c.verdict];
                    return (
                      <button
                        key={c.id}
                        className={
                          'claim ' +
                          c.verdict +
                          (selected === c.id ? ' selected' : '')
                        }
                        aria-pressed={selected === c.id}
                        onClick={() => setSelected(c.id)}
                      >
                        <span className="claim-num">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <span className="claim-text">{c.text}</span>
                        <Icon size={17} className="claim-symbol" />
                        <span className="sr-only">
                          {verdictLabels[c.verdict]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="draft-bottom">
                <span>
                  <span className="tiny-dot" />{' '}
                  {review.mode === 'ai'
                    ? 'Local AI review'
                    : 'Rule-based baseline'}{' '}
                  · {review.claims.length} sentences
                </span>
                <Button
                  className="run-button"
                  disabled={busy}
                  onClick={runReview}
                >
                  <ScanLine size={16} /> Check evidence <ArrowRight size={15} />
                </Button>
              </div>
            </section>
            <aside className="evidence-panel" aria-label="Evidence inspector">
              <div className="panel-heading">
                <h2>Behind the claim</h2>
                <span className="mono muted">{active?.id.toUpperCase()}</span>
              </div>
              {dirty ? (
                <div className="empty-state">
                  <ScanLine size={30} />
                  <h3>Ready for a fresh look</h3>
                  <p>Run a check to match your updated draft and sources.</p>
                </div>
              ) : (
                active && (
                  <div className="inspector" key={active.id}>
                    <div className={'verdict ' + active.verdict}>
                      {(() => {
                        const Icon = icons[active.verdict];
                        return <Icon size={16} />;
                      })()}
                      {verdictLabels[active.verdict]}
                    </div>
                    <p className="verdict-reason">{active.reason}</p>
                    <div className="evidence-label">
                      SOURCE TRAIL{' '}
                      <span>
                        {active.evidence.length} passage
                        {active.evidence.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    {active.evidence.length ? (
                      active.evidence.map((e, i) => (
                        <div className="evidence-card" key={e.sourceId + i}>
                          <div className="evidence-card-title">
                            <FileText size={15} />
                            <strong>
                              {
                                sources
                                  .find((s) => s.id === e.sourceId)
                                  ?.title.split(' · ')[0]
                              }
                            </strong>
                          </div>
                          <blockquote>{e.quote}</blockquote>
                          <button
                            className="text-link"
                            onClick={() =>
                              openSource(
                                sources.find((s) => s.id === e.sourceId),
                              )
                            }
                          >
                            Inspect source <ArrowRight size={14} />
                          </button>
                        </div>
                      ))
                    ) : (
                      <div className="no-evidence">
                        <CircleHelp size={23} />
                        <p>No matching passage was retrieved.</p>
                        <span>Add a source or revise this claim.</span>
                      </div>
                    )}
                    <div className="inspector-footnote">
                      A source match is a starting point for judgment, not a
                      guarantee of truth.
                    </div>
                  </div>
                )
              )}
            </aside>
          </div>
          {error && !editor && (
            <p role="alert" className="error-banner">
              {error}
            </p>
          )}
          <div className="review-overview">
            <div className="coverage">
              <div className="coverage-number">
                {dirty ? '—' : supported}
                <span>/{review.claims.length}</span>
              </div>
              <div>
                <strong>Sentences with support</strong>
                <p>
                  {review.mode === 'baseline'
                    ? 'Exact source matches in baseline mode'
                    : 'Model-assessed support; inspect the evidence'}
                </p>
              </div>
            </div>
            <div className="legend">
              {(
                ['supported', 'conflict', 'missing', 'review'] as Verdict[]
              ).map((v) => (
                <div key={v}>
                  <span className={'legend-dot ' + v} />
                  <span>{verdictLabels[v]}</span>
                  <strong>{dirty ? '—' : count(v)}</strong>
                </div>
              ))}
            </div>
          </div>
          <Tabs defaultValue="map" className="trail-section">
            <div className="trail-heading">
              <TabsList variant="line">
                <TabsTrigger value="map">Evidence map</TabsTrigger>
                <TabsTrigger value="method">Method & limitations</TabsTrigger>
              </TabsList>
              <span className="mono small muted">FOLLOW THE CONNECTIONS</span>
            </div>
            <TabsContent value="map">
              <div className="evidence-map">
                {review.claims.map((c, i) => (
                  <button
                    disabled={dirty}
                    key={c.id}
                    className={'map-row ' + c.verdict}
                    onClick={() => setSelected(c.id)}
                  >
                    <span className="map-claim">
                      <span className="mono">
                        C{String(i + 1).padStart(2, '0')}
                      </span>
                      {c.text}
                    </span>
                    <span className="map-line" />
                    <span className="map-source">
                      {c.evidence.length
                        ? [
                            ...new Set(
                              c.evidence.map(
                                (e) =>
                                  'S' +
                                  String(
                                    sources.findIndex(
                                      (s) => s.id === e.sourceId,
                                    ) + 1,
                                  ).padStart(2, '0'),
                              ),
                            ),
                          ].join(' · ')
                        : 'No match'}
                    </span>
                    <span className={'map-verdict ' + c.verdict}>
                      {verdictLabels[c.verdict]}
                    </span>
                  </button>
                ))}
              </div>
            </TabsContent>
            <TabsContent value="method">
              <div className="method-grid">
                <div>
                  <span className="eyebrow">01 / RETRIEVE</span>
                  <h3>Find the relevant passage.</h3>
                  <p>
                    The baseline splits text into sentences and ranks passages
                    by shared terms. It is intentionally transparent and runs
                    without a model.
                  </p>
                </div>
                <div>
                  <span className="eyebrow">02 / INSPECT</span>
                  <h3>Keep the evidence intact.</h3>
                  <p>
                    Exact matches count as supported. Changed numbers are
                    flagged. Other matches need human review. AI quotations must
                    match the source verbatim.
                  </p>
                </div>
                <div>
                  <span className="eyebrow">03 / DECIDE</span>
                  <h3>You make the final call.</h3>
                  <p>
                    This checks grounding in your documents, not real-world
                    truth. Paraphrases, negation, conflicting sources and
                    complex claims need careful review.
                  </p>
                </div>
              </div>
            </TabsContent>
          </Tabs>
          <footer>
            <span>
              <ScanLine size={15} /> traceglass{' '}
              <span className="muted">/ Built for a more inspectable AI.</span>
            </span>
            <span className="muted">Open source. Open to scrutiny.</span>
          </footer>
        </main>
      </div>
      <Dialog
        open={editor !== null}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setEditor(null);
            setError('');
          }
        }}
      >
        <DialogContent className="editor-dialog">
          <DialogHeader>
            <DialogTitle>
              {editor === 'draft'
                ? 'Edit your draft'
                : editor === 'source'
                  ? sourceId
                    ? 'Source document'
                    : 'Add a source'
                  : editor === 'ai'
                    ? 'A second look, with local AI'
                    : 'Every claim deserves evidence.'}
            </DialogTitle>
            <DialogDescription>
              {editor === 'draft'
                ? 'Paste the text you want to check against your sources.'
                : editor === 'source'
                  ? 'Paste plain text or import a .txt or .md file.'
                  : editor === 'ai'
                    ? 'Run a semantic review using a model on your own computer.'
                    : 'Traceglass makes AI-written text easier to inspect before you share it.'}
            </DialogDescription>
          </DialogHeader>
          {(editor === 'source' || editor === 'draft') && (
            <>
              <label className="field-label">
                {editor === 'source' ? 'Document title' : 'Draft text'}
                {editor === 'source' && (
                  <input
                    value={editTitle}
                    maxLength={160}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="e.g. Product research notes"
                  />
                )}
              </label>
              {editor === 'source' && (
                <label className="import-file">
                  Import text file
                  <input
                    type="file"
                    accept=".txt,.md,text/plain,text/markdown"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (f.size > 120000) {
                        setError('Use a text file smaller than 120 KB.');
                        return;
                      }
                      const text = await f.text();
                      if (text.length > 30000) {
                        setError(
                          'Source files must contain at most 30,000 characters.',
                        );
                        return;
                      }
                      setEditText(text);
                      if (!editTitle) setEditTitle(f.name);
                    }}
                  />
                </label>
              )}
              <textarea
                aria-label={editor === 'source' ? 'Source text' : 'Draft text'}
                value={editText}
                maxLength={editor === 'source' ? 30000 : 12000}
                onChange={(e) => setEditText(e.target.value)}
                rows={11}
                placeholder="Paste your text here…"
              />
              <div className="editor-actions">
                {editor === 'source' && sourceId && (
                  <Button
                    variant="destructive"
                    disabled={sources.length <= 1}
                    onClick={() => {
                      setSources(sources.filter((s) => s.id !== sourceId));
                      setDirty(true);
                      setEditor(null);
                      setError('');
                    }}
                  >
                    <X size={15} /> Remove source
                  </Button>
                )}
                <span className="muted small">
                  {editText.length.toLocaleString()} characters
                </span>
                <Button onClick={saveEdit}>
                  Save changes <Check size={16} />
                </Button>
              </div>
            </>
          )}
          {editor === 'about' && (
            <div className="dialog-prose">
              <p>
                <strong>1. Add your sources.</strong> Paste reference material
                into the source library. Start with the fictional workweek
                example to explore the interface.
              </p>
              <p>
                <strong>2. Check your draft.</strong> Each sentence gets a
                source trail. Green means an exact match in baseline mode; the
                other labels highlight work for a reviewer.
              </p>
              <p>
                <strong>3. Follow the trail.</strong> Select claims, inspect
                original quotations, refine your draft, and export the review as
                Markdown.
              </p>
              <p>
                Inspired by{' '}
                <a
                  href="https://aclanthology.org/2023.emnlp-main.398/"
                  target="_blank"
                  rel="noreferrer"
                >
                  ALCE
                </a>{' '}
                and{' '}
                <a
                  href="https://aclanthology.org/2024.acl-long.585/"
                  target="_blank"
                  rel="noreferrer"
                >
                  RAGTruth
                </a>
                . This project has not been benchmarked on either dataset.
              </p>
            </div>
          )}
          {editor === 'ai' && (
            <div className="dialog-prose">
              <p>
                Baseline mode works immediately. For semantic judgments, clone
                the project, install{' '}
                <a href="https://ollama.com" target="_blank" rel="noreferrer">
                  Ollama
                </a>
                , and run:
              </p>
              <pre>
                ollama pull qwen3:4b{'\n'}npm install{'\n'}npm run local
              </pre>
              <p>
                Open the local address printed in your terminal. Your draft and
                source passages go only to your configured Ollama server. The
                hosted demo does not connect to your computer.
              </p>
              <Button className="run-button" disabled={busy} onClick={runAI}>
                <Sparkles size={16} />
                {busy ? 'Reviewing with local AI…' : 'Run local AI review'}
              </Button>
            </div>
          )}
          {error && (
            <p role="alert" className="error-banner">
              {error}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
