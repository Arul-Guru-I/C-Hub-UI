import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api from '../../services/api';
import type {
  QuizQuestionDraft,
  QuizResultsResponse,
  QuizSummary,
  StudentOverview,
  QuestionSourceMode,
} from '../../services/api';
import { CheckIcon, ClockIcon, RefreshIcon, TrashIcon } from '../ui/Icons';
import './CohortQuizzes.css';

interface CohortOption {
  slug: string;
  name: string;
  student_count: number;
}

const blankQuestion = (): QuizQuestionDraft => ({
  question: '',
  options: ['', '', '', ''],
  correct_index: 0,
  explanation: '',
});

function formatDate(iso: string | null) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

function errorDetail(err: unknown, fallback: string): string {
  const d = (err as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  if (typeof d === 'string') return d;
  if (Array.isArray(d) && typeof d[0]?.msg === 'string') return d[0].msg;
  return fallback;
}

// ── Results panel ────────────────────────────────────────────────────────────

const QuizResultsPanel: React.FC<{ quizId: string; onClose: () => void }> = ({ quizId, onClose }) => {
  const [data, setData] = useState<QuizResultsResponse | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api.tests.getQuizResults(quizId)
      .then(d => { if (!cancelled) setData(d); })
      .catch(err => { if (!cancelled) setError(errorDetail(err, 'Could not load results.')); });
    return () => { cancelled = true; };
  }, [quizId]);

  return (
    <div className="cq-results">
      <div className="cq-results__head">
        <h4>Learner results</h4>
        <button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
      </div>
      {error && <div className="login-error">{error}</div>}
      {!data && !error && <div className="kb-loading">Loading results…</div>}
      {data && (
        <table className="cq-table">
          <thead>
            <tr><th>Learner</th><th>Status</th><th>Score</th><th>Submitted</th></tr>
          </thead>
          <tbody>
            {data.learners.map(l => (
              <tr key={l.user_id}>
                <td>
                  <div className="cq-table__name">{l.name}</div>
                  <div className="cq-table__email">{l.email}</div>
                </td>
                <td>
                  <span className={`badge ${l.status === 'completed' ? 'badge-success' : 'badge-muted'}`}>
                    {l.status === 'completed' ? 'Completed' : 'Pending'}
                  </span>
                </td>
                <td>{l.score !== null ? `${l.score}% (${l.correct_count}/${l.total})` : '—'}</td>
                <td>{l.submitted_at ? formatDate(l.submitted_at) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

// ── Builder ──────────────────────────────────────────────────────────────────

const QuizBuilder: React.FC<{
  topics: string[];
  difficulties: string[];
  cohorts: CohortOption[];
  onCancel: () => void;
  onCreated: (quiz: QuizSummary) => void;
}> = ({ topics, difficulties, cohorts, onCancel, onCreated }) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [topic, setTopic] = useState(topics[0] ?? '');
  const [difficulty, setDifficulty] = useState('medium');
  const [dueAt, setDueAt] = useState('');
  const [opensAt, setOpensAt] = useState('');
  const [cohort, setCohort] = useState('');
  const [students, setStudents] = useState<StudentOverview[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [questions, setQuestions] = useState<QuizQuestionDraft[]>([blankQuestion()]);

  const [draftCount, setDraftCount] = useState(5);
  const [draftMode, setDraftMode] = useState<QuestionSourceMode>('bank');
  const [drafting, setDrafting] = useState(false);
  const [draftMsg, setDraftMsg] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Load learners when the cohort changes; everyone starts selected.
  // The ref drops responses for a cohort that is no longer chosen.
  const cohortRef = useRef('');
  const changeCohort = (slug: string) => {
    setCohort(slug);
    cohortRef.current = slug;
    setStudents([]);
    setSelected(new Set());
    if (!slug) return;
    setStudentsLoading(true);
    api.cohorts.getStudents(slug, 500)
      .then(list => {
        if (cohortRef.current !== slug) return;
        setStudents(list);
        setSelected(new Set(list.map(s => s.user_id)));
      })
      .catch(() => { /* leave the list empty */ })
      .finally(() => { if (cohortRef.current === slug) setStudentsLoading(false); });
  };

  const toggleStudent = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };
  const allSelected = students.length > 0 && selected.size === students.length;

  const updateQuestion = (i: number, patch: Partial<QuizQuestionDraft>) => {
    setQuestions(qs => qs.map((q, idx) => (idx === i ? { ...q, ...patch } : q)));
  };
  const updateOption = (i: number, oi: number, value: string) => {
    setQuestions(qs => qs.map((q, idx) => {
      if (idx !== i) return q;
      const options = [...q.options];
      options[oi] = value;
      return { ...q, options };
    }));
  };
  const removeQuestion = (i: number) => setQuestions(qs => qs.filter((_, idx) => idx !== i));

  const isBlank = (q: QuizQuestionDraft) => !q.question.trim() && q.options.every(o => !o.trim());

  const handleDraft = async () => {
    if (!topic) return;
    setDrafting(true);
    setDraftMsg('');
    setError('');
    try {
      const res = await api.tests.draftQuizQuestions(topic, difficulty, draftCount, draftMode);
      // Replace untouched blank questions, append after real ones
      setQuestions(qs => [...qs.filter(q => !isBlank(q)), ...res.questions]);
      const from = res.source === 'bank' ? 'the question bank' : res.source === 'rag' ? 'AI (curriculum-grounded)' : 'AI';
      setDraftMsg(`Added ${res.questions.length} question${res.questions.length === 1 ? '' : 's'} from ${from}. Review and edit before assigning.`);
    } catch (err) {
      setError(errorDetail(err, 'Could not draft questions.'));
    } finally {
      setDrafting(false);
    }
  };

  const validate = (): string | null => {
    if (!title.trim()) return 'Give the quiz a title.';
    if (!cohort) return 'Choose a cohort to assign the quiz to.';
    if (students.length === 0) return 'This cohort has no learners yet.';
    if (selected.size === 0) return 'Select at least one learner.';
    if (questions.length === 0) return 'Add at least one question.';
    if (opensAt && dueAt && new Date(dueAt) <= new Date(opensAt)) return 'The quiz must close after it opens.';
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.question.trim()) return `Question ${i + 1} has no text.`;
      if (q.options.some(o => !o.trim())) return `Question ${i + 1} needs all four options filled in.`;
    }
    return null;
  };

  const handleSave = async () => {
    const problem = validate();
    if (problem) { setError(problem); return; }
    setSaving(true);
    setError('');
    try {
      const quiz = await api.tests.createQuiz({
        title: title.trim(),
        description: description.trim(),
        topic,
        difficulty,
        cohort,
        // Whole cohort → send empty list so the backend assigns everyone
        assignee_ids: allSelected ? [] : [...selected],
        opens_at: opensAt ? new Date(opensAt).toISOString() : null,
        due_at: dueAt ? new Date(dueAt).toISOString() : null,
        questions,
      });
      onCreated(quiz);
    } catch (err) {
      setError(errorDetail(err, 'Could not create the quiz.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card knowledge-card cq-builder anim-fade-up">
      <div className="cq-builder__head">
        <div>
          <h2 className="knowledge-card__title">New cohort quiz</h2>
          <p className="knowledge-card__desc">Write questions, or draft them with AI and edit, then assign to learners.</p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={onCancel}>Cancel</button>
      </div>

      {/* Details */}
      <section className="cq-section">
        <h3 className="cq-section__title">Details</h3>
        <div className="knowledge-form grid-2">
          <div className="form-group">
            <label htmlFor="cq-title">Title</label>
            <input id="cq-title" className="form-input kb-input" value={title} maxLength={200}
              placeholder="e.g. Week 3 — React hooks check-in" onChange={e => setTitle(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="cq-opens">Opens at (optional)</label>
            <input id="cq-opens" type="datetime-local" className="form-input kb-input" value={opensAt}
              onChange={e => setOpensAt(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="cq-due">Closes at (optional; learners can't open it afterwards)</label>
            <input id="cq-due" type="datetime-local" className="form-input kb-input" value={dueAt}
              onChange={e => setDueAt(e.target.value)} />
          </div>
          <div className="form-group">
            <label htmlFor="cq-topic">Topic</label>
            <select id="cq-topic" className="form-input kb-input" value={topic} onChange={e => setTopic(e.target.value)}>
              {topics.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="cq-difficulty">Difficulty</label>
            <select id="cq-difficulty" className="form-input kb-input" value={difficulty} onChange={e => setDifficulty(e.target.value)}>
              {difficulties.map(d => <option key={d} value={d}>{d.charAt(0).toUpperCase() + d.slice(1)}</option>)}
            </select>
          </div>
        </div>
        <div className="form-group" style={{ marginTop: 16 }}>
          <label htmlFor="cq-desc">Instructions (optional)</label>
          <textarea id="cq-desc" className="form-input kb-textarea" rows={2} value={description}
            placeholder="Shown to learners before they start" onChange={e => setDescription(e.target.value)} />
        </div>
      </section>

      {/* Assign */}
      <section className="cq-section">
        <h3 className="cq-section__title">Assign to</h3>
        <div className="form-group">
          <label htmlFor="cq-cohort">Cohort</label>
          <select id="cq-cohort" className="form-input kb-input" value={cohort} onChange={e => changeCohort(e.target.value)}>
            <option value="">Select a cohort…</option>
            {cohorts.map(c => <option key={c.slug} value={c.slug}>{c.name} ({c.student_count} learners)</option>)}
          </select>
        </div>

        {cohort && (
          <div className="cq-learners">
            {studentsLoading ? (
              <div className="kb-loading">Loading learners…</div>
            ) : students.length === 0 ? (
              <div className="kb-empty">No learners in this cohort yet.</div>
            ) : (
              <>
                <div className="cq-learners__bar">
                  <span>{selected.size} of {students.length} learners selected</span>
                  <button type="button" className="btn btn-ghost btn-sm"
                    onClick={() => setSelected(allSelected ? new Set() : new Set(students.map(s => s.user_id)))}>
                    {allSelected ? 'Clear all' : 'Select all'}
                  </button>
                </div>
                <div className="cq-learners__grid">
                  {students.map(s => (
                    <label key={s.user_id} className={`cq-learner ${selected.has(s.user_id) ? 'cq-learner--on' : ''}`}>
                      <input type="checkbox" checked={selected.has(s.user_id)} onChange={() => toggleStudent(s.user_id)} />
                      <span className="cq-learner__text">
                        <span className="cq-learner__name">{s.name}</span>
                        <span className="cq-learner__email">{s.email}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </section>

      {/* Questions */}
      <section className="cq-section">
        <div className="cq-section__row">
          <h3 className="cq-section__title">Questions ({questions.length})</h3>
        </div>

        <div className="cq-draft">
          <span className="cq-draft__label">Draft with AI</span>
          <select className="form-input kb-input cq-draft__count" value={draftCount}
            onChange={e => setDraftCount(Number(e.target.value))} aria-label="Number of questions to draft">
            {[3, 5, 10, 15, 20].map(n => <option key={n} value={n}>{n} questions</option>)}
          </select>
          <select className="form-input kb-input cq-draft__count" value={draftMode}
            onChange={e => setDraftMode(e.target.value as QuestionSourceMode)} aria-label="Question source">
            <option value="bank">From question bank</option>
            <option value="fresh">Generate freshly</option>
          </select>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleDraft} disabled={drafting || !topic}>
            {drafting ? 'Drafting…' : `Draft ${topic} questions`}
          </button>
        </div>
        {draftMsg && <div className="kb-msg kb-msg--success" style={{ marginBottom: 12 }}><CheckIcon size={14} /> {draftMsg}</div>}

        {questions.map((q, i) => (
          <div key={i} className="cq-question">
            <div className="cq-question__head">
              <span className="question-card__num">Question {i + 1}</span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeQuestion(i)}
                title="Remove question" aria-label={`Remove question ${i + 1}`}>
                <TrashIcon size={14} />
              </button>
            </div>
            <textarea className="form-input kb-textarea" rows={2} placeholder="Question text"
              value={q.question} onChange={e => updateQuestion(i, { question: e.target.value })} />
            <div className="cq-options">
              {q.options.map((opt, oi) => (
                <label key={oi} className={`cq-option ${q.correct_index === oi ? 'cq-option--correct' : ''}`}>
                  <input type="radio" name={`cq-correct-${i}`} checked={q.correct_index === oi}
                    onChange={() => updateQuestion(i, { correct_index: oi })}
                    title="Mark as correct answer" aria-label={`Option ${String.fromCharCode(65 + oi)} is correct`} />
                  <span className="option-btn__letter">{String.fromCharCode(65 + oi)}</span>
                  <input className="form-input kb-input" placeholder={`Option ${String.fromCharCode(65 + oi)}`}
                    value={opt} onChange={e => updateOption(i, oi, e.target.value)} />
                </label>
              ))}
            </div>
            <input className="form-input kb-input" placeholder="Explanation shown after submitting (optional)"
              value={q.explanation} onChange={e => updateQuestion(i, { explanation: e.target.value })} />
          </div>
        ))}

        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setQuestions(qs => [...qs, blankQuestion()])}>
          + Add question
        </button>
      </section>

      <div className="kb-action-bar">
        {error && <div className="login-error" style={{ margin: 0 }}>{error}</div>}
        <button className="btn btn-primary" onClick={handleSave} disabled={saving} style={{ marginLeft: 'auto' }}>
          {saving ? 'Assigning…' : `Assign to ${selected.size || 0} learner${selected.size === 1 ? '' : 's'}`}
        </button>
      </div>
    </div>
  );
};

// ── Tab ──────────────────────────────────────────────────────────────────────

const CohortQuizzesTab: React.FC<{ topics: string[]; difficulties: string[] }> = ({ topics, difficulties }) => {
  const [cohorts, setCohorts] = useState<CohortOption[]>([]);
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const [building, setBuilding] = useState(false);
  const [openResults, setOpenResults] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    api.cohorts.listCohorts()
      .then(list => setCohorts(list.map(c => ({ slug: c.slug, name: c.name, student_count: c.student_count }))))
      .catch(() => setCohorts([]));
  }, []);

  const fetchQuizzes = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setQuizzes(await api.tests.listQuizzes(filter || undefined));
    } catch (err) {
      setError(errorDetail(err, 'Could not load quizzes.'));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { fetchQuizzes(); }, [fetchQuizzes]);

  const handleDelete = async (quiz: QuizSummary) => {
    if (!window.confirm(`Delete "${quiz.title}"? Learners who haven't taken it will no longer see it. Scores already submitted stay in their history.`)) return;
    setDeleting(quiz.quiz_id);
    try {
      await api.tests.deleteQuiz(quiz.quiz_id);
      if (openResults === quiz.quiz_id) setOpenResults(null);
      fetchQuizzes();
    } catch (err) {
      setError(errorDetail(err, 'Could not delete the quiz.'));
    } finally {
      setDeleting(null);
    }
  };

  const cohortName = useMemo(() => Object.fromEntries(cohorts.map(c => [c.slug, c.name])), [cohorts]);

  if (building) {
    return (
      <QuizBuilder
        topics={topics}
        difficulties={difficulties}
        cohorts={cohorts}
        onCancel={() => setBuilding(false)}
        onCreated={quiz => {
          setBuilding(false);
          setNotice(`"${quiz.title}" assigned to ${quiz.assignee_count} learner${quiz.assignee_count === 1 ? '' : 's'}.`);
          fetchQuizzes();
        }}
      />
    );
  }

  return (
    <div className="knowledge-tab anim-fade-up">
      <div className="card knowledge-card">
        <div className="cq-builder__head">
          <div>
            <h2 className="knowledge-card__title">Cohort quizzes</h2>
            <p className="knowledge-card__desc">Quizzes you've assigned, and how learners are doing.</p>
          </div>
          <div className="cq-toolbar">
            <select className="form-input kb-input cq-filter" value={filter} onChange={e => setFilter(e.target.value)}
              aria-label="Filter by cohort">
              <option value="">All cohorts</option>
              {cohorts.map(c => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
            <button className="btn btn-ghost btn-sm" onClick={fetchQuizzes} title="Refresh" aria-label="Refresh">
              <RefreshIcon size={14} />
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => { setNotice(''); setBuilding(true); }}>
              + New quiz
            </button>
          </div>
        </div>

        {notice && <div className="kb-msg kb-msg--success" style={{ marginBottom: 16 }}><CheckIcon size={14} /> {notice}</div>}
        {error && <div className="login-error">{error}</div>}

        {loading ? (
          <div className="kb-loading">Loading quizzes…</div>
        ) : quizzes.length === 0 ? (
          <div className="kb-empty">No quizzes assigned yet. Create one to get started.</div>
        ) : (
          <div className="cq-list">
            {quizzes.map(q => {
              const pct = q.assignee_count ? Math.round((q.completed_count / q.assignee_count) * 100) : 0;
              const overdue = q.due_at && new Date(q.due_at) < new Date();
              return (
                <div key={q.quiz_id} className="cq-item">
                  <div className="cq-item__main">
                    <div className="cq-item__title">{q.title}</div>
                    <div className="cq-item__meta">
                      <span className="badge badge-primary">{q.cohort_name || cohortName[q.cohort] || q.cohort}</span>
                      <span>{q.topic} · {q.difficulty} · {q.num_questions} questions</span>
                      {q.opens_at && q.window_status === 'upcoming' && (
                        <span className="cq-due"><ClockIcon size={11} /> Opens {formatDate(q.opens_at)}</span>
                      )}
                      {q.due_at && (
                        <span className={overdue ? 'cq-due cq-due--past' : 'cq-due'}>
                          <ClockIcon size={11} /> {overdue ? 'Closed' : 'Closes'} {formatDate(q.due_at)}
                        </span>
                      )}
                      {q.curriculum_item_id && <span className="badge badge-gold">In curriculum</span>}
                    </div>
                  </div>
                  <div className="cq-item__progress">
                    <div className="cq-item__count">{q.completed_count}/{q.assignee_count} done</div>
                    <div className="results-bar"><div className="results-bar__fill" style={{ width: `${pct}%`, background: 'var(--color-primary-light)' }} /></div>
                    <div className="cq-item__avg">{q.average_score !== null ? `Avg ${q.average_score}%` : 'No submissions yet'}</div>
                  </div>
                  <div className="cq-item__actions">
                    <button className="btn btn-secondary btn-sm"
                      onClick={() => setOpenResults(openResults === q.quiz_id ? null : q.quiz_id)}>
                      {openResults === q.quiz_id ? 'Hide results' : 'Results'}
                    </button>
                    <button className="btn btn-ghost btn-sm" onClick={() => handleDelete(q)}
                      disabled={deleting === q.quiz_id} title="Delete quiz" aria-label={`Delete ${q.title}`}>
                      <TrashIcon size={14} />
                    </button>
                  </div>
                  {openResults === q.quiz_id && (
                    <div className="cq-item__results">
                      <QuizResultsPanel key={q.quiz_id} quizId={q.quiz_id} onClose={() => setOpenResults(null)} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default CohortQuizzesTab;
