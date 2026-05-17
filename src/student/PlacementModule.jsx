import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Brain,
  Code2,
  Database,
  Mic,
  CheckCircle2,
  Lock,
  Circle,
  TrendingUp,
} from 'lucide-react';
import './PlacementModule.css';

const PROGRESS_KEY = 'placementProgressV2';
const LEVEL_DEADLINE_DAYS = 5;

const defaultProgress = {
  levelStartAt: null,
  aptitude: { completed: false, score: 0, answers: Array(10).fill('') },
  dsa: { completed: false, score: 0, attempts: 0 },
  sql: { completed: false, solved: 0, total: 3, score: 0, answer: '', queryText: '' },
  mock: { completed: false, score: 0, mentorApproved: false },
};

const aptitudeQuestions = [
  { question: 'If 20% of a number is 48, what is the number?', options: ['120', '240', '300', '360'], answer: '240' },
  { question: 'A train covers 120 km in 2 hours. Speed is?', options: ['40 km/h', '50 km/h', '60 km/h', '70 km/h'], answer: '60 km/h' },
  { question: 'Simplify: 15% of 200', options: ['15', '20', '25', '30'], answer: '30' },
  { question: 'Average of 10, 20, 30 is?', options: ['15', '20', '25', '30'], answer: '20' },
  { question: 'Next number: 2, 4, 8, 16, ?', options: ['20', '24', '32', '64'], answer: '32' },
  { question: 'Profit if CP=500 and SP=600', options: ['10%', '15%', '20%', '25%'], answer: '20%' },
  { question: 'Simple interest on 1000 at 10% for 2 years', options: ['100', '150', '200', '250'], answer: '200' },
  { question: 'LCM of 6 and 8', options: ['12', '18', '24', '48'], answer: '24' },
  { question: '12 workers finish work in 10 days. 6 workers need?', options: ['15', '18', '20', '24'], answer: '20' },
  { question: 'Ratio of 45:60 in simplest form', options: ['2:3', '3:4', '4:5', '5:6'], answer: '3:4' },
];

const sqlQuestion = {
  question: 'Which SQL clause is used to filter grouped records?',
  options: ['WHERE', 'GROUP BY', 'HAVING', 'ORDER BY'],
  answer: 'HAVING',
};

const taskDescriptors = [
  {
    key: 'aptitude',
    title: 'Aptitude Task',
    subtitle: '10-question assessment, Save & Next enabled',
    icon: Brain,
    actionLabel: 'Solve',
  },
  {
    key: 'dsa',
    title: 'DSA Task',
    subtitle: 'Code editor with run and multiple attempts',
    icon: Code2,
    actionLabel: 'Solve',
  },
  {
    key: 'sql',
    title: 'SQL Task',
    subtitle: 'MCQ + query practice with retry',
    icon: Database,
    actionLabel: 'Solve',
  },
  {
    key: 'mock',
    title: 'Mock Interview',
    subtitle: 'Expected duration: 20-30 mins, mentor-led flow',
    icon: Mic,
    actionLabel: 'Attend Interview',
  },
];

const readProgress = () => {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return defaultProgress;
    const parsed = JSON.parse(raw);
    return {
      levelStartAt: parsed?.levelStartAt || null,
      aptitude: {
        ...defaultProgress.aptitude,
        ...(parsed?.aptitude || {}),
        answers: Array.isArray(parsed?.aptitude?.answers)
          ? [...Array(10)].map((_, idx) => parsed.aptitude.answers[idx] || '')
          : Array(10).fill(''),
      },
      dsa: { ...defaultProgress.dsa, ...(parsed?.dsa || {}) },
      sql: { ...defaultProgress.sql, ...(parsed?.sql || {}) },
      mock: { ...defaultProgress.mock, ...(parsed?.mock || {}) },
    };
  } catch (err) {
    return defaultProgress;
  }
};

const PlacementModule = () => {
  const navigate = useNavigate();
  const [progress, setProgress] = useState(readProgress);
  const [activeModal, setActiveModal] = useState(null);
  const [aptitudeIndex, setAptitudeIndex] = useState(0);
  const [aptitudeAnswers, setAptitudeAnswers] = useState(Array(10).fill(''));
  const [aptitudeMsg, setAptitudeMsg] = useState('');
  const [sqlChoice, setSqlChoice] = useState('');
  const [sqlQueryText, setSqlQueryText] = useState('SELECT department, COUNT(*) FROM students GROUP BY department HAVING COUNT(*) > 1;');
  const [sqlMsg, setSqlMsg] = useState('');

  useEffect(() => {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  }, [progress]);

  useEffect(() => {
    if (progress.levelStartAt) return;
    setProgress((prev) => ({ ...prev, levelStartAt: new Date().toISOString() }));
  }, [progress.levelStartAt]);

  const closeModal = () => {
    setActiveModal(null);
    setAptitudeMsg('');
    setSqlMsg('');
  };

  const openAptitude = () => {
    setAptitudeAnswers(progress.aptitude.answers || Array(10).fill(''));
    setAptitudeIndex(0);
    setAptitudeMsg('No timer: attempt all questions carefully.');
    setActiveModal('aptitude');
  };

  const openSql = () => {
    setSqlChoice(progress.sql.answer || '');
    setSqlQueryText(progress.sql.queryText || 'SELECT department, COUNT(*) FROM students GROUP BY department HAVING COUNT(*) > 1;');
    setSqlMsg('No timer: you can retry until correct.');
    setActiveModal('sql');
  };

  const saveAptitudeNext = () => {
    const nextIdx = Math.min(aptitudeIndex + 1, aptitudeQuestions.length - 1);
    setAptitudeIndex(nextIdx);
    setAptitudeMsg(`Saved Q${aptitudeIndex + 1}. Continue to next question.`);
  };

  const submitAllAptitude = () => {
    if (aptitudeAnswers.some((answer) => !answer)) {
      setAptitudeMsg('Mandatory completion: answer all 10 questions before Submit All.');
      return;
    }

    const correct = aptitudeAnswers.reduce((count, answer, idx) => (
      answer === aptitudeQuestions[idx].answer ? count + 1 : count
    ), 0);
    const score = Math.round((correct / aptitudeQuestions.length) * 100);

    setProgress((prev) => ({
      ...prev,
      aptitude: {
        ...prev.aptitude,
        completed: true,
        score,
        answers: aptitudeAnswers,
      },
    }));

    setAptitudeMsg(`Submitted. Score ${score}%. Minimum required is 70%.`);
  };

  const submitSqlAttempt = () => {
    const queryHasHaving = /having/i.test(sqlQueryText);
    const passed = sqlChoice === sqlQuestion.answer && queryHasHaving;

    setProgress((prev) => ({
      ...prev,
      sql: {
        ...prev.sql,
        completed: passed,
        score: passed ? 100 : 0,
        solved: passed ? prev.sql.total || 3 : 0,
        answer: sqlChoice,
        queryText: sqlQueryText,
      },
    }));

    setSqlMsg(passed ? 'Correct. SQL task completed.' : 'Not correct yet. Retry and submit again.');
  };

  const markMentorApproved = () => {
    setProgress((prev) => ({
      ...prev,
      mock: { ...prev.mock, mentorApproved: true },
    }));
  };

  const handleTaskAction = (task) => {
    if (task.title === 'DSA Task') {
      navigate('/student/placement/dsa');
      return;
    }

    if (task.title === 'Aptitude Task') {
      openAptitude();
      return;
    }

    if (task.title === 'SQL Task') {
      openSql();
      return;
    }

    if (task.title === 'Mock Interview') {
      setProgress((prev) => ({
        ...prev,
        mock: { ...prev.mock, completed: true, score: 100 },
      }));
    }
  };

  const student = (() => {
    try {
      return JSON.parse(localStorage.getItem('student')) || {};
    } catch (err) {
      return {};
    }
  })();

  const levelStartMs = progress.levelStartAt ? new Date(progress.levelStartAt).getTime() : Date.now();
  const elapsedDays = Math.floor((Date.now() - levelStartMs) / (1000 * 60 * 60 * 24));
  const daysLeft = Math.max(LEVEL_DEADLINE_DAYS - elapsedDays, 0);
  const withinDeadline = elapsedDays < LEVEL_DEADLINE_DAYS;

  const levelOneTasks = taskDescriptors.map((task) => {
    if (task.key === 'sql') {
      return {
        ...task,
        statusText: `${Number(progress.sql.score || 0)}%`,
        score: `${Number(progress.sql.solved || 0)}/${Number(progress.sql.total || 3)} solved`,
        complete: Boolean(progress.sql.completed),
      };
    }

    if (task.key === 'mock') {
      return {
        ...task,
        statusText: `${Number(progress.mock.score || 0)}%`,
        score: progress.mock.mentorApproved ? 'Mentor Approved' : 'Mentor Validation Pending',
        complete: Boolean(progress.mock.completed),
      };
    }

    return {
      ...task,
      statusText: `${Number(progress[task.key]?.score || 0)}%`,
      score: `${Number(progress[task.key]?.score || 0)}/100`,
      complete: Boolean(progress[task.key]?.completed),
    };
  });

  const completedCount = levelOneTasks.filter((item) => item.complete).length;
  const levelProgress = Math.round((completedCount / levelOneTasks.length) * 100);
  const overallProgress = levelProgress;

  const readinessScore = Math.round(
    (
      Number(progress.aptitude.score || 0) +
      Number(progress.dsa.score || 0) +
      Number(progress.sql.score || 0) +
      Number(progress.mock.score || 0)
    ) / 4,
  );

  const eligibility = {
    mandatory: Boolean(progress.aptitude.completed && progress.dsa.completed && progress.sql.completed && progress.mock.completed),
    minScore: Boolean((progress.aptitude.score || 0) >= 70 && (progress.sql.score || 0) >= 70 && progress.dsa.completed),
    mentor: Boolean(progress.mock.mentorApproved),
    deadline: withinDeadline,
  };

  const canUnlockLevel2 = eligibility.mandatory && eligibility.minScore && eligibility.mentor && eligibility.deadline;

  return (
    <div className="placement-page">
      <div className="placement-shell">
        <header className="placement-header">
          <button className="back-btn" onClick={() => navigate('/student')}>
            <ArrowLeft size={16} />
            Back to Dashboard
          </button>
          <div className="placement-hero">
            <p className="hero-kicker">Placement Module</p>
            <h1>Placement Preparation</h1>
            <p>Complete levels to become placement ready</p>
            <div className="overall-progress-wrap">
              <div className="progress-meta">
                <span>Overall Completion</span>
                <strong>{overallProgress}%</strong>
              </div>
              <div className="overall-progress-track">
                <div className="overall-progress-fill" style={{ width: `${overallProgress}%` }} />
              </div>
            </div>
          </div>
        </header>

        <section className="placement-grid">
          <aside className="placement-side-card student-card">
            <div className="student-row">
              <div className="avatar-badge">{String(student?.name || 'S').charAt(0)}</div>
              <div>
                <h3>{student?.name || 'Rahul Sharma'}</h3>
                <p>{student?.dept || 'CSE'} - {student?.sem ? `Sem ${student.sem}` : '3rd Year'}</p>
              </div>
            </div>
            <div className="mentor-line">Mentor: Prof. Anita Verma</div>
            <div className="levels-mini-list">
              <div className="mini-level active">Level 1 <span>{levelProgress}%</span></div>
              <div className="mini-level locked">Level 2 <Lock size={14} /></div>
              <div className="mini-level locked">Level 3 <Lock size={14} /></div>
            </div>
            <div className="readiness-box">
              <p>Readiness Score</p>
              <div>
                <strong>{readinessScore}%</strong>
                <span>{readinessScore >= 70 ? 'On Track' : 'Start'}</span>
              </div>
            </div>
          </aside>

          <main className="placement-main-card">
            <div className="main-title-row">
              <div className="title-badge">
                <CheckCircle2 size={28} />
              </div>
              <div>
                <h2>Level 1 Progress</h2>
                <p>Learning-focused mode: no timer per test, strict completion controls.</p>
              </div>
            </div>

            <div className="level-progress-card">
              <div>
                <span>Level 1 Completion</span>
                <strong>{levelProgress}%</strong>
              </div>
              <div className="overall-progress-track">
                <div className="overall-progress-fill" style={{ width: `${levelProgress}%` }} />
              </div>
            </div>

            <div className="task-list">
              {levelOneTasks.map((task) => {
                const Icon = task.icon;
                return (
                  <article key={task.title} className="task-item">
                    <div className="task-left">
                      <span className="task-icon"><Icon size={16} /></span>
                      <div>
                        <h4>{task.title}</h4>
                        <p>{task.subtitle}</p>
                      </div>
                    </div>
                    <div className="task-right">
                      <span className={`task-status ${task.complete ? 'done' : 'pending'}`}>{task.statusText}</span>
                      <small>{task.score}</small>
                      <button type="button" onClick={() => handleTaskAction(task)}>{task.actionLabel}</button>
                    </div>
                  </article>
                );
              })}
            </div>

            <section className="criteria-panel">
              <h3>Progression Controls</h3>
              <ul>
                <li><CheckCircle2 size={16} /> Mandatory completion: all tasks must be completed (no level skip)</li>
                <li><CheckCircle2 size={16} /> Minimum score: Aptitude &gt;= 70%, SQL correct, DSA must pass</li>
                <li><CheckCircle2 size={16} /> Mentor validation required for interview</li>
                <li><CheckCircle2 size={16} /> Complete Level 1 within 5 days</li>
              </ul>
            </section>
          </main>

          <aside className="placement-side-card status-card">
            <h3>Level Status</h3>
            <div className="status-row">
              <span><CheckCircle2 size={16} /> Aptitude Round</span>
              <strong>{progress.aptitude.score || 0}%</strong>
            </div>
            <div className="status-row">
              <span><CheckCircle2 size={16} /> DSA and SQL Tasks</span>
              <strong>{Math.round((Number(progress.dsa.score || 0) + Number(progress.sql.score || 0)) / 2)}%</strong>
            </div>
            <div className="status-row">
              <span><Circle size={16} /> Mock Interview</span>
              <strong>{progress.mock.score || 0}%</strong>
            </div>
            <div className="status-row">
              <span><Circle size={16} /> Level Deadline</span>
              <strong>{withinDeadline ? `${daysLeft} day(s) left` : 'Expired'}</strong>
            </div>

            <div className="mentor-line" style={{ marginTop: 10 }}>
              Expected duration: 20-30 mins. Mentor controls interview flow.
            </div>

            <button className="continue-btn" type="button" onClick={markMentorApproved} style={{ marginTop: 10 }}>
              {progress.mock.mentorApproved ? 'Mentor Approved' : 'Mark Mentor Approved'}
            </button>

            <div className="locked-level">
              <div className="locked-head">
                <Lock size={16} />
                <h4>Level 2 Locked</h4>
              </div>
              <p>Complete Level 1 to unlock</p>
              <ul>
                <li>{eligibility.mandatory ? 'Done' : 'Pending'}: Mandatory completion</li>
                <li>{eligibility.minScore ? 'Done' : 'Pending'}: Minimum score rule</li>
                <li>{eligibility.mentor ? 'Done' : 'Pending'}: Mentor validation</li>
                <li>{eligibility.deadline ? 'Done' : 'Pending'}: 5-day deadline</li>
              </ul>
              <button disabled={!canUnlockLevel2}>{canUnlockLevel2 ? 'Ready to Unlock' : 'Unlock Level 2'}</button>
            </div>

            <div className="ready-banner">
              <TrendingUp size={18} />
              <div>
                <strong>Placement Readiness: {readinessScore}%</strong>
                <p>Status: {canUnlockLevel2 ? 'Completed' : 'In Progress'}</p>
              </div>
            </div>
          </aside>
        </section>

        {activeModal === 'aptitude' && (
          <div className="mcq-overlay" role="dialog" aria-modal="true">
            <div className="mcq-modal">
              <h3>Aptitude (No Timer)</h3>
              <div className="mcq-nav-grid">
                {aptitudeQuestions.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`mcq-nav-btn ${aptitudeIndex === idx ? 'active' : ''} ${aptitudeAnswers[idx] ? 'answered' : ''}`}
                    onClick={() => setAptitudeIndex(idx)}
                  >
                    Q{idx + 1}
                  </button>
                ))}
              </div>
              <p className="mcq-question">Q{aptitudeIndex + 1}. {aptitudeQuestions[aptitudeIndex].question}</p>
              <div className="mcq-options">
                {aptitudeQuestions[aptitudeIndex].options.map((option) => (
                  <label key={option} className="mcq-option">
                    <input
                      type="radio"
                      name="aptitude-option"
                      checked={aptitudeAnswers[aptitudeIndex] === option}
                      onChange={() => {
                        const next = [...aptitudeAnswers];
                        next[aptitudeIndex] = option;
                        setAptitudeAnswers(next);
                      }}
                    />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
              <p className="mcq-result">{aptitudeMsg}</p>
              <div className="mcq-actions">
                <button type="button" onClick={closeModal} className="ghost-btn">Close</button>
                <button type="button" onClick={saveAptitudeNext}>Save & Next</button>
                <button type="button" onClick={submitAllAptitude}>Submit All</button>
              </div>
            </div>
          </div>
        )}

        {activeModal === 'sql' && (
          <div className="mcq-overlay" role="dialog" aria-modal="true">
            <div className="mcq-modal">
              <h3>SQL (No Timer)</h3>
              <p className="mcq-question">{sqlQuestion.question}</p>
              <div className="mcq-options">
                {sqlQuestion.options.map((option) => (
                  <label key={option} className="mcq-option">
                    <input
                      type="radio"
                      name="sql-option"
                      checked={sqlChoice === option}
                      onChange={() => setSqlChoice(option)}
                    />
                    <span>{option}</span>
                  </label>
                ))}
              </div>
              <label style={{ display: 'block', marginTop: 10, fontWeight: 600, color: '#1e293b' }}>Query Editor</label>
              <textarea
                value={sqlQueryText}
                onChange={(e) => setSqlQueryText(e.target.value)}
                className="mcq-sql-editor"
                spellCheck={false}
              />
              <p className="mcq-result">{sqlMsg}</p>
              <div className="mcq-actions">
                <button type="button" onClick={closeModal} className="ghost-btn">Close</button>
                <button type="button" onClick={() => { setSqlChoice(''); setSqlMsg('Retry mode enabled.'); }}>Retry</button>
                <button type="button" onClick={submitSqlAttempt} disabled={!sqlChoice}>Submit SQL</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PlacementModule;
