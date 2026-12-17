const ACTIVITY_RULES = [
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

/** Categorize journal text into activity tags and generate a reflection message. */
export function analyseJournalText(text) {
  const activities = ACTIVITY_RULES
    .filter(([, re]) => re.test(text))
    .map(([category]) => ({ category, description: `${category} activity detected` }));

  if (!activities.length) {
    activities.push({ category: 'Personal Development', description: 'Personal activity' });
  }

  return {
    activities,
    reflection:
      'Thanks for checking in. Your day is one part of a much longer story, and noticing it is a meaningful first step.',
    note: 'Rule-based demo analysis. Connect a Gemini API key on the server to enable richer natural-language analysis.',
  };
}

/** Compute the next 0..100 growth score from prior entries and detected activities. */
export function computeNextScore(previousEntries, activities) {
  const prevScore = previousEntries.length ? previousEntries[previousEntries.length - 1].score : 50;
  const positive = activities.filter((a) => a.category !== 'Recreation and Rest').length;
  return Math.min(100, Math.max(25, prevScore + Math.max(2, positive * 3) - 1));
}
