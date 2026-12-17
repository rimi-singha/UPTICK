const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgoIso(daysAgo) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString();
}

export function formatShortDate(iso) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
}

export function formatLongDate(iso) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
}

function toLocalDayKey(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

const LOCAL_ACTIVITY_RULES = [
  [
    'Learning & Education',
    /study|studied|learn|class|college|java|dsa|algorithm|data structure|read|assignment|course|lecture|exam|semester|notes/i,
  ],
  [
    'Career & Skills',
    /project|code|built|build|work|career|design|shipped|practice|react|node\.?js|node|mongo(?:db)?|github|commit|pr|pull request|portfolio|interview|resume|prep/i,
  ],
  [
    'Physical Well-being',
    /walk|exercise|gym|badminton|run|sport|yoga|workout|stretch|match|fitness/i,
  ],
  [
    'Social Connections',
    /friend|family|talk|met|call|dinner|peer|team|club|mentor/i,
  ],
  [
    'Recreation and Rest',
    /rest|break|relax|movie|music|sleep|nap|recharge|game/i,
  ],
];

/** Local keyword fallback mirroring server/src/analyser.js without requiring Gemini. */
export function analyseTextLocally(text) {
  const activities = LOCAL_ACTIVITY_RULES
    .filter(([, re]) => re.test(text))
    .map(([category]) => ({ category, description: `${category} activity detected` }));

  if (!activities.length) {
    activities.push({ category: 'Personal Development', description: 'Personal activity' });
  }

  return {
    activities,
    reflection:
      'Thanks for checking in. Your day is one part of a much longer story, and noticing it is a meaningful first step.',
    note: 'Rule-based analysis active (no Gemini API key required).',
  };
}

export function computeNextLocalScore(previousEntries, activities) {
  const prevScore = previousEntries.length ? previousEntries[previousEntries.length - 1].score : 50;
  const positive = activities.filter((a) => a.category !== 'Recreation and Rest').length;
  return Math.min(100, Math.max(25, prevScore + Math.max(2, positive * 3) - 1));
}

const DEMO_DAY_TEMPLATES = [
  {
    score: 54,
    text: 'Reviewed Java OOP fundamentals after college lectures and set up a fresh GitHub repository for my personal project.',
    reflection: 'Setting clear foundations makes daily momentum easier to sustain.',
    activities: [
      { category: 'Learning & Education', description: 'Java OOP review & college lectures' },
      { category: 'Career & Skills', description: 'Initialized project repository on GitHub' },
    ],
  },
  {
    score: 58,
    text: 'Solved 3 array and two-pointer DSA problems in Java, then played an evening badminton match with friends.',
    reflection: 'Balancing focused problem solving with physical energy kept your focus sharp.',
    activities: [
      { category: 'Learning & Education', description: 'DSA two-pointer problems in Java' },
      { category: 'Physical Well-being', description: 'Badminton match' },
      { category: 'Social Connections', description: 'Played with college friends' },
    ],
  },
  {
    score: 56,
    text: 'Busy college lab day and assignment submission. Took a quiet evening break to listen to music and recharge.',
    reflection: 'Protecting rest after heavy academic blocks prevents burnout.',
    activities: [
      { category: 'Learning & Education', description: 'College lab and assignment work' },
      { category: 'Recreation and Rest', description: 'Music and evening recharge' },
    ],
  },
  {
    score: 61,
    text: 'Scaffolded a React dashboard layout for my personal project and pushed 4 clean commits to GitHub.',
    reflection: 'Visible progress in your codebase builds real engineering confidence.',
    activities: [
      { category: 'Career & Skills', description: 'React dashboard UI & GitHub commits' },
    ],
  },
  {
    score: 64,
    text: 'Built Node.js Express routes and tested MongoDB connection schemas locally; revised recursion patterns for DSA.',
    reflection: 'Connecting backend skills alongside DSA theory strengthens your full-stack profile.',
    activities: [
      { category: 'Career & Skills', description: 'Node.js Express API & MongoDB schemas' },
      { category: 'Learning & Education', description: 'DSA recursion revision' },
    ],
  },
  {
    score: 62,
    text: 'Updated my technical resume bullets for career preparation and caught up with family over dinner.',
    reflection: 'Career prep works best in steady, low-stress iterations.',
    activities: [
      { category: 'Career & Skills', description: 'Resume refinement for career prep' },
      { category: 'Social Connections', description: 'Dinner with family' },
    ],
  },
  {
    score: 66,
    text: 'Great Saturday badminton session in the morning, followed by Java Collections practice and GitHub README cleanup.',
    reflection: 'A well-rounded weekend check-in across fitness, learning, and documentation.',
    activities: [
      { category: 'Physical Well-being', description: 'Morning badminton session' },
      { category: 'Learning & Education', description: 'Java Collections practice' },
      { category: 'Career & Skills', description: 'GitHub documentation update' },
    ],
  },
  {
    score: 63,
    text: 'Slow Sunday reset — reviewed weekly college notes briefly and took an afternoon break away from screens.',
    reflection: 'Intentional downtime helps consolidate everything you studied this week.',
    activities: [
      { category: 'Learning & Education', description: 'Reviewed weekly college notes' },
      { category: 'Recreation and Rest', description: 'Screen-free afternoon reset' },
    ],
  },
  {
    score: 67,
    text: 'Solved linked-list and stack DSA problems in Java and attended an algorithms seminar at college.',
    reflection: 'Consistent daily reps in core data structures are compounding.',
    activities: [
      { category: 'Learning & Education', description: 'Java linked-list & stack DSA + college seminar' },
    ],
  },
  {
    score: 70,
    text: 'Integrated MongoDB aggregation queries into the Node.js backend and connected React state cleanly.',
    reflection: 'End-to-end integration work shows growing full-stack fluency.',
    activities: [
      { category: 'Career & Skills', description: 'MongoDB queries, Node.js API & React integration' },
    ],
  },
  {
    score: 68,
    text: 'Practised mock behavioral questions for career preparation and walked 4 km in the evening to clear my head.',
    reflection: 'Articulating your projects clearly is just as important as building them.',
    activities: [
      { category: 'Career & Skills', description: 'Mock interview career preparation' },
      { category: 'Physical Well-being', description: '4 km evening walk' },
    ],
  },
  {
    score: 72,
    text: 'Fixed an edge case in my React chart component, opened a GitHub pull request, and played doubles badminton.',
    reflection: 'Shipping fixes and staying active on the court made for a strong day.',
    activities: [
      { category: 'Career & Skills', description: 'React bugfix & GitHub PR' },
      { category: 'Physical Well-being', description: 'Doubles badminton match' },
    ],
  },
  {
    score: 71,
    text: 'Prepared Java multithreading notes for college mid-semesters and discussed project architecture with a peer.',
    reflection: 'Explaining concepts to peers deepens your own grasp.',
    activities: [
      { category: 'Learning & Education', description: 'Java multithreading & college exam prep' },
      { category: 'Social Connections', description: 'Peer architecture discussion' },
    ],
  },
  {
    score: 69,
    text: 'Long college project critique followed by a relaxed movie night to unwind.',
    reflection: 'Giving yourself space to rest keeps long-term consistency sustainable.',
    activities: [
      { category: 'Learning & Education', description: 'College project critique' },
      { category: 'Recreation and Rest', description: 'Movie night recharge' },
    ],
  },
  {
    score: 73,
    text: 'Completed 4 binary-search DSA problems in Java and refactored Node.js middleware for cleaner error handling.',
    reflection: 'Clean structure in both algorithms and APIs pays off quickly.',
    activities: [
      { category: 'Learning & Education', description: 'Binary search DSA in Java' },
      { category: 'Career & Skills', description: 'Node.js error-handling refactor' },
    ],
  },
  {
    score: 76,
    text: 'Deployed a preview build of my personal project, indexed MongoDB collections, and tagged a release on GitHub.',
    reflection: 'Turning local code into a live, tagged milestone is a big step forward.',
    activities: [
      { category: 'Career & Skills', description: 'MongoDB indexing & GitHub release tag' },
    ],
  },
  {
    score: 74,
    text: 'Attended college DBMS lecture and spent an hour organizing career preparation links and target roles.',
    reflection: 'Pairing coursework with deliberate career planning keeps direction clear.',
    activities: [
      { category: 'Learning & Education', description: 'College DBMS lecture' },
      { category: 'Career & Skills', description: 'Target role & career prep planning' },
    ],
  },
  {
    score: 78,
    text: 'High-energy badminton practice after classes, then polished React responsive breakpoints on my portfolio.',
    reflection: 'Physical stamina and craft detail reinforced each other today.',
    activities: [
      { category: 'Physical Well-being', description: 'Badminton practice session' },
      { category: 'Career & Skills', description: 'React responsive portfolio polish' },
    ],
  },
  {
    score: 75,
    text: 'Solved tree traversal DSA problems in Java and met friends at the campus cafe for an hour.',
    reflection: 'Meaningful social breaks keep solo study sustainable.',
    activities: [
      { category: 'Learning & Education', description: 'Java tree traversal DSA practice' },
      { category: 'Social Connections', description: 'Campus catch-up with friends' },
    ],
  },
  {
    score: 77,
    text: 'Wrote API validation tests in Node.js and reviewed MongoDB schema indexes for my personal project.',
    reflection: 'Testing and data modeling habits separate prototypes from dependable apps.',
    activities: [
      { category: 'Career & Skills', description: 'Node.js API tests & MongoDB modeling' },
    ],
  },
  {
    score: 74,
    text: 'Light college coursework review and early sleep to recover from a packed week.',
    reflection: 'Rest is part of the growth curve, not a pause from it.',
    activities: [
      { category: 'Learning & Education', description: 'Light college coursework review' },
      { category: 'Recreation and Rest', description: 'Early sleep and recovery' },
    ],
  },
  {
    score: 79,
    text: 'Practised dynamic programming DSA problems in Java and completed a timed mock coding interview.',
    reflection: 'Practising under gentle time pressure builds real interview composure.',
    activities: [
      { category: 'Learning & Education', description: 'Java dynamic programming DSA' },
      { category: 'Career & Skills', description: 'Timed mock coding interview' },
    ],
  },
  {
    score: 81,
    text: 'Added dark mode polish in React, connected new Node.js endpoints, and pushed 6 commits to GitHub.',
    reflection: 'Rapid, focused shipping across the stack pushed your score to a new high.',
    activities: [
      { category: 'Career & Skills', description: 'React dark mode, Node.js API & GitHub commits' },
    ],
  },
  {
    score: 80,
    text: 'Played competitive badminton singles, then reviewed Java Streams and OS concepts for college.',
    reflection: 'Staying consistent across court sessions and academics is paying off.',
    activities: [
      { category: 'Physical Well-being', description: 'Competitive badminton singles' },
      { category: 'Learning & Education', description: 'Java Streams & college OS revision' },
    ],
  },
  {
    score: 83,
    text: 'Built MongoDB persistence helpers, updated project architecture diagrams on GitHub, and did career prep outreach.',
    reflection: 'Combining technical depth with proactive outreach opens real opportunities.',
    activities: [
      { category: 'Career & Skills', description: 'MongoDB helpers, GitHub docs & career outreach' },
    ],
  },
  {
    score: 81,
    text: 'Finished college lab viva cleanly and took a relaxed walk with music in the evening.',
    reflection: 'A calm close to academic deliverables.',
    activities: [
      { category: 'Learning & Education', description: 'Completed college lab viva' },
      { category: 'Physical Well-being', description: 'Evening walk' },
      { category: 'Recreation and Rest', description: 'Music and decompression' },
    ],
  },
  {
    score: 84,
    text: 'Solved graph BFS/DFS DSA problems in Java and shipped React search & filter enhancements on my personal project.',
    reflection: 'Strong momentum in both algorithmic problem solving and frontend craft.',
    activities: [
      { category: 'Learning & Education', description: 'Java graph BFS/DFS DSA' },
      { category: 'Career & Skills', description: 'React UI enhancements on personal project' },
    ],
  },
  {
    score: 82,
    text: 'Reviewed behavioral STAR stories for career preparation and had dinner with college teammates.',
    reflection: 'Sharpening your story alongside peer support keeps preparation grounded.',
    activities: [
      { category: 'Career & Skills', description: 'Career prep STAR story refinement' },
      { category: 'Social Connections', description: 'Dinner with college teammates' },
    ],
  },
  {
    score: 85,
    text: 'End-to-end testing on React + Node.js + MongoDB project, squashed commits on GitHub, and played badminton.',
    reflection: 'Your full-stack project, code hygiene, and fitness routine are working in sync.',
    activities: [
      { category: 'Career & Skills', description: 'React/Node.js/MongoDB testing & GitHub cleanup' },
      { category: 'Physical Well-being', description: 'Badminton session' },
    ],
  },
  {
    score: 87,
    text: 'Completed a 30-day DSA + Java milestone review, shipped a clean GitHub portfolio update, and planned next career prep targets.',
    reflection: 'Thirty days of deliberate check-ins turned scattered effort into visible progress.',
    activities: [
      { category: 'Learning & Education', description: '30-day DSA & Java milestone review' },
      { category: 'Career & Skills', description: 'GitHub portfolio update & career prep plan' },
    ],
  },
];

/** Build 30 detailed daily demo records ending today. */
export function buildDemoEntries() {
  return DEMO_DAY_TEMPLATES.map((tpl, idx) => {
    const daysAgo = DEMO_DAY_TEMPLATES.length - 1 - idx;
    const createdAt = daysAgoIso(daysAgo);
    return {
      id: `demo-day-${String(idx + 1).padStart(2, '0')}`,
      createdAt,
      dateLabel: formatShortDate(createdAt),
      text: tpl.text,
      score: tpl.score,
      reflection: tpl.reflection,
      activities: tpl.activities,
      isHistoricalBaseline: false,
    };
  });
}

// Sparse weekly baseline checkpoints from 364 days ago up to 35 days ago (48 weekly points).
const HISTORICAL_WEEKLY_SCORES = [
  34, 35, 34, 36, 37, 36, 38, 39, 38, 40, 41, 40, 42, 43, 41, 44,
  45, 44, 46, 45, 47, 48, 46, 49, 48, 50, 49, 51, 50, 52, 51, 50,
  52, 53, 51, 54, 53, 52, 54, 55, 53, 52, 54, 55, 53, 54, 52, 53,
];

/**
 * Build sparse weekly simulated historical baseline points across 6-12 months prior to the 30-day demo window.
 * Kept separate from actual recorded demo entries so stats and journal history remain strictly accurate.
 */
export function buildHistoricalBaselinePoints() {
  return HISTORICAL_WEEKLY_SCORES.map((score, idx) => {
    const daysAgo = 364 - idx * 7;
    const createdAt = daysAgoIso(daysAgo);
    return {
      id: `demo-baseline-${String(idx + 1).padStart(2, '0')}`,
      createdAt,
      dateLabel: formatShortDate(createdAt),
      fullDate: formatLongDate(createdAt),
      score,
      detail: 'Simulated weekly historical baseline (pre-30-day demo)',
      activities: [],
      isHistoricalBaseline: true,
    };
  });
}

export const INITIAL_DEMO_GOALS = [
  {
    id: 'demo-goal-1',
    title: 'Solve 150 DSA problems in Java',
    meta: 'DSA & Java prep',
    progress: 78,
  },
  {
    id: 'demo-goal-2',
    title: 'Ship React + Node.js + MongoDB capstone',
    meta: 'Personal project',
    progress: 70,
  },
  {
    id: 'demo-goal-3',
    title: 'Maintain weekly GitHub commits & portfolio',
    meta: 'GitHub & Career prep',
    progress: 85,
  },
  {
    id: 'demo-goal-4',
    title: 'Complete mock interviews & resume review',
    meta: 'Career preparation',
    progress: 60,
  },
  {
    id: 'demo-goal-5',
    title: 'Play badminton 3x a week',
    meta: 'Physical well-being',
    progress: 90,
  },
  {
    id: 'demo-goal-6',
    title: 'Finish college DBMS & OS lab coursework',
    meta: 'College academics',
    progress: 100,
  },
];

/** Filter timeline points accurately for 1W, 1M, 6M, and 1Y windows. */
export function filterTimelineByRange(entries, range, { includeHistoricalBaseline = false } = {}) {
  const now = Date.now();
  const daysByRange = { '1W': 7, '1M': 30, '6M': 180, '1Y': 365 };
  const windowDays = daysByRange[range] || 30;
  const cutoffMs = now - windowDays * DAY_MS;

  const sortedEntries = [...entries]
    .filter((e) => {
      const ts = new Date(e.createdAt || Date.now()).getTime();
      return ts >= cutoffMs;
    })
    .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0))
    .map((e) => ({
      id: e.id,
      date: e.dateLabel,
      fullDate: formatLongDate(e.createdAt || new Date().toISOString()),
      score: e.score,
      detail: e.reflection,
      activities: (e.activities || []).map((a) => a.description || a.category),
      isHistoricalBaseline: false,
      createdAt: e.createdAt,
    }));

  const earliestEntryTs = sortedEntries.length
    ? new Date(sortedEntries[0].createdAt || now).getTime()
    : now;

  let baselinePoints = [];
  if (includeHistoricalBaseline && (range === '6M' || range === '1Y')) {
    baselinePoints = buildHistoricalBaselinePoints()
      .filter((p) => {
        const ts = new Date(p.createdAt).getTime();
        return ts >= cutoffMs && ts < earliestEntryTs;
      })
      .map((p) => ({
        id: p.id,
        date: p.dateLabel,
        fullDate: p.fullDate,
        score: p.score,
        detail: p.detail,
        activities: [],
        isHistoricalBaseline: true,
        createdAt: p.createdAt,
      }));
  }

  const points = [...baselinePoints, ...sortedEntries];
  return {
    points,
    recordedCount: sortedEntries.length,
    baselineCount: baselinePoints.length,
  };
}

/** Evaluate earned and upcoming milestones strictly from actual recorded entries and goals. */
export function computeMilestones(entries, goals) {
  const scores = entries.map((e) => e.score);
  const personalBest = scores.length ? Math.max(...scores) : 0;
  const streak = computeConsecutiveStreak(entries);
  const uniqueCategories = new Set(
    entries.flatMap((e) => (e.activities || []).map((a) => a.category))
  ).size;
  const completedGoals = goals.filter((g) => g.progress >= 100).length;

  const items = [
    {
      id: 'first-step',
      title: 'First Check-In',
      desc: 'Log your very first reflection',
      earned: entries.length >= 1,
    },
    {
      id: 'streak-7',
      title: '7-Day Rhythm',
      desc: 'Reach a 7-day consecutive check-in streak',
      earned: streak >= 7,
    },
    {
      id: 'entries-14',
      title: '14-Day Momentum',
      desc: 'Record at least 14 journal entries',
      earned: entries.length >= 14,
    },
    {
      id: 'entries-30',
      title: '30-Day Habit',
      desc: 'Complete 30 recorded reflections',
      earned: entries.length >= 30,
    },
    {
      id: 'peak-85',
      title: 'Peak Performer',
      desc: 'Achieve a growth score of 85 or higher',
      earned: personalBest >= 85,
    },
    {
      id: 'multi-domain',
      title: 'Well-Rounded',
      desc: 'Log activities across 4+ life categories',
      earned: uniqueCategories >= 4,
    },
    {
      id: 'goal-finisher',
      title: 'Goal Finisher',
      desc: 'Complete a personal goal at 100%',
      earned: completedGoals >= 1,
    },
  ];

  const earnedCount = items.filter((m) => m.earned).length;
  return { earnedCount, totalCount: items.length, items };
}

/** Compute consecutive-day check-in streak ending at the most recent entry. */
export function computeConsecutiveStreak(entries) {
  if (!entries.length) return 0;
  const uniqueDays = [...new Set(entries.map((e) => toLocalDayKey(e.createdAt || new Date().toISOString())))].sort();
  if (!uniqueDays.length) return 0;

  let streak = 1;
  for (let i = uniqueDays.length - 1; i > 0; i -= 1) {
    const curr = new Date(`${uniqueDays[i]}T12:00:00`);
    const prev = new Date(`${uniqueDays[i - 1]}T12:00:00`);
    const diffDays = Math.round((curr - prev) / DAY_MS);
    if (diffDays === 1) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

/** Derive all dashboard statistics consistently from recorded entries and goals. */
export function computeDashboardMetrics(entries, goals) {
  const ordered = [...entries].sort(
    (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0)
  );
  const currentScore = ordered.length ? ordered[ordered.length - 1].score : null;
  const previousScore = ordered.length > 1 ? ordered[ordered.length - 2].score : null;
  const delta = currentScore !== null && previousScore !== null ? currentScore - previousScore : null;
  const personalBest = ordered.length ? Math.max(...ordered.map((e) => e.score)) : null;
  const averageScore = ordered.length
    ? Math.round(ordered.reduce((sum, e) => sum + e.score, 0) / ordered.length)
    : null;
  const streakDays = computeConsecutiveStreak(ordered);
  const daysTracked = new Set(
    ordered.map((e) => toLocalDayKey(e.createdAt || new Date().toISOString()))
  ).size;

  const counts = new Map();
  ordered.forEach((e) => {
    (e.activities || []).forEach((a) => {
      counts.set(a.category, (counts.get(a.category) || 0) + 1);
    });
  });
  const totalTags = [...counts.values()].reduce((s, n) => s + n, 0) || 1;
  const categoryBreakdown = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([category, count]) => ({
      category,
      count,
      percent: Math.round((count / totalTags) * 100),
    }));

  const milestones = computeMilestones(ordered, goals);
  const completedGoals = goals.filter((g) => g.progress >= 100).length;

  return {
    currentScore,
    delta,
    personalBest,
    averageScore,
    streakDays,
    daysTracked,
    categoryBreakdown,
    milestones,
    completedGoals,
  };
}
