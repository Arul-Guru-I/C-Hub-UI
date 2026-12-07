import React, { useEffect, useState } from 'react';
import api from '../../services/api';
import type { AssignedQuiz } from '../../services/api';
import { ClockIcon } from '../ui/Icons';
import './CohortQuizzes.css';

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}

function scoreColor(score: number) {
  if (score >= 75) return 'var(--color-success)';
  if (score >= 50) return 'var(--color-warning)';
  return 'var(--color-danger)';
}

const AssignedQuizzesTab: React.FC<{ onStart: (quiz: AssignedQuiz) => void; starting: string | null }> = ({ onStart, starting }) => {
  const [quizzes, setQuizzes] = useState<AssignedQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.tests.getMyAssignedQuizzes()
      .then(setQuizzes)
      .catch(() => setError('Could not load your assigned quizzes.'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="tests-empty">Loading assigned quizzes…</div>;
  if (error) return <div className="login-error">{error}</div>;
  if (quizzes.length === 0) return <div className="tests-empty">No quizzes have been assigned to you yet.</div>;

  const pending = quizzes.filter(q => q.status === 'pending');
  const done = quizzes.filter(q => q.status === 'completed');

  const renderQuiz = (q: AssignedQuiz) => {
    const overdue = q.status === 'pending' && (q.window_status === 'closed' || (q.due_at && new Date(q.due_at) < new Date()));
    const notYet = q.status === 'pending' && q.window_status === 'upcoming';
    return (
      <div key={q.quiz_id} className="cq-item card anim-fade-up">
        <div className="cq-item__main">
          <div className="cq-item__title">{q.title}</div>
          {q.description && <div className="cq-item__desc">{q.description}</div>}
          <div className="cq-item__meta">
            <span>{q.topic} · {q.difficulty} · {q.num_questions} questions</span>
            {q.created_by_name && <span>Assigned by {q.created_by_name}</span>}
            {notYet && q.opens_at && (
              <span className="cq-due"><ClockIcon size={11} /> Opens {formatDate(q.opens_at)}</span>
            )}
            {q.due_at && q.status === 'pending' && (
              <span className={overdue ? 'cq-due cq-due--past' : 'cq-due'}>
                <ClockIcon size={11} /> {overdue ? 'Closed' : 'Closes'} {formatDate(q.due_at)}
              </span>
            )}
          </div>
        </div>
        <div className="cq-item__actions">
          {q.status === 'completed' && q.score !== null ? (
            <div className="cq-item__score">
              <span style={{ color: scoreColor(q.score) }}>{q.score}%</span>
              <small>{q.correct_count}/{q.total} correct</small>
            </div>
          ) : (
            <button className="btn btn-primary btn-sm" onClick={() => onStart(q)} disabled={starting !== null || notYet || !!overdue}>
              {starting === q.quiz_id ? 'Opening…' : notYet ? 'Not open yet' : overdue ? 'Closed' : 'Start quiz'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="cq-assigned">
      <h3 className="cq-section__title">To do ({pending.length})</h3>
      {pending.length === 0
        ? <div className="tests-empty">You're all caught up.</div>
        : <div className="cq-list">{pending.map(renderQuiz)}</div>}
      {done.length > 0 && (
        <>
          <h3 className="cq-section__title" style={{ marginTop: 24 }}>Completed ({done.length})</h3>
          <div className="cq-list">{done.map(renderQuiz)}</div>
        </>
      )}
    </div>
  );
};

export default AssignedQuizzesTab;
