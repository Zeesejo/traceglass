import type { ReviewInput } from './engine.ts';

export const demo: ReviewInput = {
  draft:
    'The pilot included 240 participants across three offices.\n\nThe four-day workweek reduced reported burnout by 42%.\n\nAverage weekly output remained unchanged during the pilot.\n\nEvery participating employee preferred the shorter week.\n\nThe results suggest a shorter workweek could improve employee wellbeing.',
  sources: [
    {
      id: 's1',
      title: 'Pilot findings · October 2025',
      text: 'The pilot included 240 participants across three offices. The four-day workweek reduced reported burnout by 24%. Average weekly output remained unchanged during the pilot. The pilot ran for six months. Results were based on voluntary self-report surveys and internal output measures.',
    },
    {
      id: 's2',
      title: 'Employee survey · Appendix B',
      text: 'Of the 240 participants, 198 completed the final survey. The survey asked about wellbeing, scheduling and overall satisfaction. Some respondents reported difficulty coordinating meetings with external partners. The shorter workweek was associated with higher self-reported wellbeing among survey respondents.',
    },
    {
      id: 's3',
      title: 'Research notes · Limitations',
      text: 'The study had no randomized control group. Participation was voluntary and limited to three offices in one company. A longer observation period is needed to understand the durability of the results. The findings should not be generalized to all industries.',
    },
  ],
};
