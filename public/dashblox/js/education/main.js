// DashBlox Academy (Education Mode) — Interactive Math, Science, Coding & World Quizzes with Explanations & DashBitz.
import { requireSession, addCoins, updateChallengeProgress, recordWorldPlayed, completeStarterStep } from '../auth.js';
import { ruinsSfx } from '../ruins/audio.js';
import { hapticPattern } from '../core/audio.js';
import { flashEdgeVignette, burstConfetti } from '../core/vfx2d.js';
import { createMultiplayer } from '../multiplayer.js';
import { submitLeaderboardScore } from '../supabase.js';

const session = requireSession();
if (!session) {
  location.replace('index.html');
  throw new Error('Session required');
}
recordWorldPlayed(session.username, 'education', 'Education Mode', 'education.html');
const mp = createMultiplayer({
  roomId: 'dashblox-academy',
  scene: null,
  session,
});

const SUBJECTS = {
  math: {
    name: 'Math Dash',
    icon: '🧮',
    color: '#38bdf8',
    generate(diff) {
      const max = diff === 'master' ? 24 : diff === 'scholar' ? 14 : 9;
      const ops = diff === 'explorer' ? ['+', '-'] : ['+', '-', '×'];
      const op = ops[Math.floor(Math.random() * ops.length)];
      let a = 2 + Math.floor(Math.random() * max);
      let b = 2 + Math.floor(Math.random() * max);
      if (op === '-' && b > a) [a, b] = [b, a];
      const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
      const choices = new Set([ans]);
      while (choices.size < 4) {
        const off = (Math.floor(Math.random() * 9) - 4) || 3;
        choices.add(Math.max(0, ans + off));
      }
      return {
        q: `What is ${a} ${op} ${b}?`,
        choices: [...choices].sort(() => Math.random() - 0.5).map(String),
        answer: String(ans),
        explain: `${a} ${op} ${b} equals ${ans}.`,
      };
    },
  },
  science: {
    name: 'Science Lab',
    icon: '🔬',
    color: '#22c55e',
    bank: [
      { q: 'Which planet is closest to the Sun?', choices: ['Mercury', 'Venus', 'Mars', 'Earth'], answer: 'Mercury', explain: 'Mercury orbits closest to the Sun at an average distance of 58 million km.' },
      { q: 'What gas do plants absorb from the air for photosynthesis?', choices: ['Carbon Dioxide', 'Oxygen', 'Nitrogen', 'Helium'], answer: 'Carbon Dioxide', explain: 'Plants take in CO₂ and water using sunlight to produce glucose and release oxygen.' },
      { q: 'What is the chemical symbol for Water?', choices: ['H₂O', 'CO₂', 'O₂', 'NaCl'], answer: 'H₂O', explain: 'Each water molecule has 2 Hydrogen atoms bonded to 1 Oxygen atom.' },
      { q: 'What force pulls objects toward the Earth?', choices: ['Gravity', 'Magnetism', 'Friction', 'Inertia'], answer: 'Gravity', explain: 'Gravity is the attractive force between objects with mass.' },
      { q: 'At what temperature does water boil at sea level?', choices: ['100°C', '0°C', '50°C', '212°C'], answer: '100°C', explain: 'Water boils at 100°C (which equals 212°F) at standard atmospheric pressure.' },
      { q: 'Which part of a cell contains its DNA?', choices: ['Nucleus', 'Cell Wall', 'Ribosome', 'Vacuole'], answer: 'Nucleus', explain: 'The nucleus acts as the control center of eukaryotic cells and houses genetic DNA.' },
      { q: 'What is the hardest naturally occurring mineral?', choices: ['Diamond', 'Quartz', 'Gold', 'Obsidian'], answer: 'Diamond', explain: 'Diamond scores a 10 out of 10 on the Mohs hardness scale.' },
      { q: 'How long does it take light from the Sun to reach Earth?', choices: ['~8 minutes', '~8 seconds', '~8 hours', '~1 day'], answer: '~8 minutes', explain: 'Sunlight travels 150 million km at 300,000 km/s, taking about 8 minutes and 20 seconds.' },
      { q: 'Which organ pumps blood through the human body?', choices: ['Heart', 'Lungs', 'Liver', 'Kidneys'], answer: 'Heart', explain: 'The heart contracts rhythmically to circulate oxygen-rich blood everywhere.' },
      { q: 'What type of energy is stored in a stretched rubber band?', choices: ['Elastic Potential', 'Kinetic', 'Thermal', 'Nuclear'], answer: 'Elastic Potential', explain: 'Stretching stores elastic potential energy, which turns into kinetic energy when released.' },
    ],
  },
  coding: {
    name: 'Coding & Logic',
    icon: '💻',
    color: '#a855f7',
    bank: [
      { q: 'In JavaScript, which keyword declares a variable that cannot be reassigned?', choices: ['const', 'let', 'var', 'loop'], answer: 'const', explain: '`const` creates a read-only reference so the variable cannot be reassigned.' },
      { q: 'What does HTML stand for?', choices: ['HyperText Markup Language', 'High Tech Modern Logic', 'Hyperlink Text Mode', 'Home Tool Markup'], answer: 'HyperText Markup Language', explain: 'HTML is the standard markup language used to structure web pages.' },
      { q: 'In binary, what decimal number does 1010 represent?', choices: ['10', '8', '12', '5'], answer: '10', explain: '1×8 + 0×4 + 1×2 + 0×1 = 8 + 2 = 10.' },
      { q: 'Which CSS property changes the text color of an element?', choices: ['color', 'background', 'font-size', 'border'], answer: 'color', explain: '`color` sets the foreground text color, while `background` sets the backdrop.' },
      { q: 'What is an infinite loop?', choices: ['A loop whose condition never becomes false', 'A loop that runs 10 times', 'A syntax error', 'A type of array'], answer: 'A loop whose condition never becomes false', explain: 'If the exit condition is never met, the loop repeats forever.' },
      { q: 'What is the index of the first item in a JavaScript array?', choices: ['0', '1', '-1', '2'], answer: '0', explain: 'JavaScript arrays are zero-indexed, so `arr[0]` is the first element.' },
      { q: 'Which HTTP status code means "OK / Success"?', choices: ['200', '404', '500', '301'], answer: '200', explain: '200 OK indicates the request succeeded; 404 means Not Found.' },
      { q: 'What does `&&` mean in programming?', choices: ['Logical AND', 'Logical OR', 'Assignment', 'Not Equal'], answer: 'Logical AND', explain: '`A && B` is true only when both A and B are true.' },
    ],
  },
  world: {
    name: 'World & History',
    icon: '🌍',
    color: '#f59e0b',
    bank: [
      { q: 'Which is the largest ocean on Earth?', choices: ['Pacific Ocean', 'Atlantic Ocean', 'Indian Ocean', 'Arctic Ocean'], answer: 'Pacific Ocean', explain: 'The Pacific Ocean covers more than 30% of Earth’s surface.' },
      { q: 'What is the capital city of Japan?', choices: ['Tokyo', 'Kyoto', 'Osaka', 'Seoul'], answer: 'Tokyo', explain: 'Tokyo has been Japan’s capital since 1868.' },
      { q: 'In which city did the historic Oregon Trail begin?', choices: ['Independence, MO', 'Boston, MA', 'Denver, CO', 'Portland, OR'], answer: 'Independence, MO', explain: 'Most pioneers outfitted their wagons in Independence, Missouri.' },
      { q: 'Which continent has the most countries?', choices: ['Africa', 'Asia', 'Europe', 'South America'], answer: 'Africa', explain: 'Africa has 54 sovereign countries, more than any other continent.' },
      { q: 'Who was the first person to walk on the Moon?', choices: ['Neil Armstrong', 'Buzz Aldrin', 'Yuri Gagarin', 'John Glenn'], answer: 'Neil Armstrong', explain: 'Neil Armstrong stepped onto the Moon on July 20, 1969, during Apollo 11.' },
      { q: 'Which mountain range separates Europe from Asia?', choices: ['Ural Mountains', 'Alps', 'Andes', 'Rockies'], answer: 'Ural Mountains', explain: 'The Ural Mountains run north-to-south through western Russia.' },
      { q: 'Which ancient civilization built Machu Picchu?', choices: ['Inca', 'Maya', 'Aztec', 'Roman'], answer: 'Inca', explain: 'The Inca Empire built Machu Picchu in the Peruvian Andes in the 15th century.' },
      { q: 'What is the longest river in South America?', choices: ['Amazon River', 'Nile River', 'Mississippi River', 'Yangtze River'], answer: 'Amazon River', explain: 'The Amazon flows roughly 6,400 km across South America.' },
    ],
  },
};

const bestKey = `bv_edu_best_${session.username}`;
const _rawBest = Number(localStorage.getItem(bestKey));
let totalLearned = Number.isFinite(_rawBest) && _rawBest >= 0 ? Math.floor(_rawBest) : 0;

const QUIZ_LENGTH = 10;
const state = {
  subject: 'math',
  diff: 'scholar',
  qIndex: 0,
  totalQ: QUIZ_LENGTH,
  correct: 0,
  streak: 0,
  dashBitz: 0,
  questions: [],
  answered: false,
};

const elMenu = document.getElementById('edu-menu');
const elQuiz = document.getElementById('edu-quiz');
const elDone = document.getElementById('edu-done');
const elProgress = document.getElementById('edu-progress');
const elStreak = document.getElementById('edu-streak');
const elCoins = document.getElementById('edu-coins');
const elQuestion = document.getElementById('edu-question');
const elChoices = document.getElementById('edu-choices');
const elExplain = document.getElementById('edu-explain');
const elNext = document.getElementById('btn-next');

const btnMute = document.getElementById('btn-mute');
btnMute.textContent = ruinsSfx.muted ? '🔇' : '🔊';
btnMute.onclick = () => {
  const m = ruinsSfx.toggleMute();
  btnMute.textContent = m ? '🔇' : '🔊';
};
document.getElementById('btn-leave').onclick = () => { location.href = 'home.html'; };

document.querySelectorAll('[data-diff]').forEach((b) => {
  b.onclick = () => {
    document.querySelectorAll('[data-diff]').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    state.diff = b.dataset.diff;
  };
});

document.querySelectorAll('[data-subj]').forEach((b) => {
  b.onclick = () => startQuiz(b.dataset.subj);
});

function startQuiz(subjKey) {
  ruinsSfx.unlock();
  ruinsSfx.click();
  state.subject = subjKey;
  state.qIndex = 0;
  state.correct = 0;
  state.streak = 0;
  state.dashBitz = 0;

  const subj = SUBJECTS[subjKey];
  if (subj.generate) {
    state.questions = Array.from({ length: QUIZ_LENGTH }, () => subj.generate(state.diff));
  } else {
    const pool = [...subj.bank].sort(() => Math.random() - 0.5);
    state.questions = pool.slice(0, Math.min(QUIZ_LENGTH, pool.length));
  }
  state.totalQ = state.questions.length;

  elMenu.hidden = true;
  elDone.hidden = true;
  elQuiz.hidden = false;
  renderQuestion();
}

function renderQuestion() {
  const item = state.questions[state.qIndex];
  state.answered = false;
  elExplain.hidden = true;
  elNext.hidden = true;
  elProgress.textContent = `${SUBJECTS[state.subject].icon} ${SUBJECTS[state.subject].name} • Question ${state.qIndex + 1} / ${state.totalQ}`;
  elStreak.textContent = `🔥 Streak: ${state.streak}`;
  elCoins.textContent = `+${state.dashBitz} DB`;
  elQuestion.textContent = item.q;

  const opts = [...item.choices].sort(() => Math.random() - 0.5);
  elChoices.innerHTML = '';
  opts.forEach((opt) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'edu-choice';
    btn.textContent = opt;
    btn.onclick = () => handleAnswer(btn, opt, item);
    elChoices.appendChild(btn);
  });
}

function handleAnswer(btn, picked, item) {
  if (state.answered) return;
  state.answered = true;
  const isRight = picked === item.answer;

  [...elChoices.children].forEach((c) => {
    c.disabled = true;
    if (c.textContent === item.answer) c.classList.add('correct');
  });

  if (isRight) {
    state.correct += 1;
    state.streak += 1;
    totalLearned += 1;
    try { localStorage.setItem(bestKey, String(totalLearned)); } catch { /* ignore */ }
    const reward = 5 + Math.min(5, state.streak);
    state.dashBitz += reward;
    addCoins(session.username, reward);
    updateChallengeProgress(session.username, 'coins', reward);
    ruinsSfx.shard();
    hapticPattern(state.streak >= 3 ? 'combo' : 'collect');
    flashEdgeVignette(state.streak >= 3 ? 'combo' : 'win', state.streak >= 3 ? 0.55 : 0.35);
    if (state.streak >= 3) burstConfetti(elStreak, { count: 14, spread: 90 });
    if (state.streak >= 2) {
      mp.sendEvent('edu_quiz', {
        text: `${session.displayName} hit a 🔥 ${state.streak}x streak in ${SUBJECTS[state.subject].name}!`,
      });
    }
  } else {
    btn.classList.add('wrong');
    state.streak = 0;
    ruinsSfx.hurt();
    hapticPattern('hit');
    flashEdgeVignette('danger', 0.55);
  }

  elStreak.textContent = `🔥 Streak: ${state.streak}`;
  elCoins.textContent = `+${state.dashBitz} DB`;
  elExplain.textContent = `${isRight ? '✅ Correct!' : '❌ Not quite.'} ${item.explain}`;
  elExplain.hidden = false;
  elNext.textContent = state.qIndex + 1 >= state.totalQ ? 'Finish Lesson ▶' : 'Next Question ▶';
  elNext.hidden = false;
  mp.update(0.1, { x: 0, y: 0, z: 0 }, 0, 'idle', 0, state.streak, totalLearned * 25 + state.dashBitz * 10);
}

elNext.onclick = () => {
  state.qIndex += 1;
  if (state.qIndex >= state.totalQ) {
    elQuiz.hidden = true;
    elDone.hidden = false;
    const bonus = state.correct === state.totalQ ? 25 : 10;
    state.dashBitz += bonus;
    addCoins(session.username, bonus);
    updateChallengeProgress(session.username, 'coins', bonus);
    completeStarterStep(session.username, 'play_game');
    const score = totalLearned * 25 + state.dashBitz * 10;
    submitLeaderboardScore('education', score, null, session);
    if (state.correct >= 4) {
      mp.announceActivity?.(`${session.displayName} aced ${SUBJECTS[state.subject].name} (${state.correct}/${state.totalQ}) in DashBlox Academy!`, '🎓');
      try {
        localStorage.setItem('bv_edu_boost_' + session.username, String(Date.now() + 15 * 60 * 1000));
      } catch { /* ignore */ }
    }
    ruinsSfx.portal();
    const boostMsg = state.correct >= 4 ? ' • ⚡ 2x Arcade DashBitz Boost active for 15m!' : '';
    document.getElementById('done-stats').textContent =
      `You got ${state.correct}/${state.totalQ} right (+${state.dashBitz} DashBitz earned) • Lifetime mastered: ${totalLearned}${boostMsg}`;
  } else {
    renderQuestion();
  }
};

document.getElementById('btn-again').onclick = () => startQuiz(state.subject);
const backToSubjects = () => {
  elDone.hidden = true;
  elQuiz.hidden = true;
  elMenu.hidden = false;
};
document.getElementById('btn-subjects').onclick = backToSubjects;
document.getElementById('btn-quiz-back').onclick = backToSubjects;

window.addEventListener('dashblox:match-start', () => {
  startQuiz(state.subject || 'math');
});
window.addEventListener('dashblox:coop-boost', () => {
  state.streak += 1;
  state.dashBitz += 10;
  addCoins(session.username, 10);
  elStreak.textContent = `🔥 Streak: ${state.streak}`;
  elCoins.textContent = `+${state.dashBitz} DB`;
  ruinsSfx.relic();
});
