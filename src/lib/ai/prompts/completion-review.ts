import {
  type Lang,
  type ReviewLevel,
  TONE_EN,
  TONE_ZH,
  JSON_INSTRUCTION,
} from './common';

export interface CompletionReviewParams {
  level: ReviewLevel;
  entityName: string;
  entityDescription?: string;
  userReview: string;
  satisfaction: number;
  language: Lang;
  childSummary?: string;
  linkedGoals?: string;
}

const LEVEL_LABELS: Record<ReviewLevel, { en: string; zh: string }> = {
  task: { en: 'task', zh: '任务' },
  quest: { en: 'quest', zh: '副本' },
  chapter: { en: 'chapter', zh: '章节' },
  season: { en: 'season', zh: '主线' },
};

const DEPTH_INSTRUCTIONS: Record<ReviewLevel, { en: string; zh: string }> = {
  task: {
    en: 'Be concise: summary max 1 sentence, max 2 insights, max 1 growth suggestion, 1-sentence affirmation.',
    zh: '简洁模式：summary 最多1句，insights 最多2条，growthSuggestions 最多1条，affirmation 1句。',
  },
  quest: {
    en: 'Be strategic: summary 1-2 sentences, up to 3 insights focusing on patterns across tasks, 1-2 growth suggestions, 1-sentence affirmation.',
    zh: '策略模式：summary 1-2句，insights 最多3条（关注任务间的模式），growthSuggestions 1-2条，affirmation 1句。',
  },
  chapter: {
    en: 'Be developmental: summary 2-3 sentences, up to 4 insights focusing on growth trajectory across quests, 2-3 growth suggestions, affirmation reflecting the arc.',
    zh: '发展模式：summary 2-3句，insights 最多4条（关注副本间的成长轨迹），growthSuggestions 2-3条，affirmation 体现成长弧线。',
  },
  season: {
    en: 'Be reflective: summary 3-4 sentences, up to 5 insights covering values alignment and identity shifts, 2-3 growth suggestions about life direction, affirmation celebrating the transformation.',
    zh: '反思模式：summary 3-4句，insights 最多5条（涵盖价值观对齐和身份转变），growthSuggestions 2-3条（关于人生方向），affirmation 庆祝蜕变。',
  },
};

const OUTPUT_SCHEMA = `{
  "affirmation": "string — encouraging words specific to what was accomplished",
  "summary": "string — what happened and why it matters",
  "insights": ["string — observation or pattern worth noting"],
  "growthSuggestions": ["string — actionable next step"]
}`;

export function buildCompletionReviewPrompt(params: CompletionReviewParams): string {
  const { level, entityName, entityDescription, userReview, satisfaction, language, childSummary, linkedGoals } = params;
  const isZh = language === 'zh';
  const label = LEVEL_LABELS[level][language];
  const tone = isZh ? TONE_ZH : TONE_EN;
  const depth = DEPTH_INSTRUCTIONS[level][language];

  const sections: string[] = [];

  // Role + tone
  sections.push(tone);

  // What was completed
  sections.push(isZh
    ? `## 完成的${label}\n- 名称：${entityName}${entityDescription ? `\n- 描述：${entityDescription}` : ''}\n- 用户回顾：${userReview || '(未填写)'}\n- 满意度：${satisfaction}/5`
    : `## Completed ${label}\n- Name: ${entityName}${entityDescription ? `\n- Description: ${entityDescription}` : ''}\n- User review: ${userReview || '(None)'}\n- Satisfaction: ${satisfaction}/5`
  );

  // Child context (scaled by level)
  if (childSummary) {
    sections.push(isZh
      ? `## 下级完成情况\n${childSummary}`
      : `## Completed items within this ${label}\n${childSummary}`
    );
  }

  // Linked goals (for alignment insights)
  if (linkedGoals) {
    sections.push(isZh
      ? `## 关联目标\n${linkedGoals}`
      : `## Linked goals\n${linkedGoals}`
    );
  }

  // Analysis instructions
  sections.push(isZh
    ? `## 分析要求\n${depth}`
    : `## Analysis instructions\n${depth}`
  );

  // For quest+ levels, add pattern instruction
  if (level !== 'task') {
    sections.push(isZh
      ? '在 insights 中关注跨子项的模式和趋势，而不是单个子项的细节。'
      : 'In insights, focus on patterns and trends across child items, not details of individual items.'
    );
  }

  // For season level, add values/identity instruction
  if (level === 'season') {
    sections.push(isZh
      ? '在 insights 中包含价值观反思（这个主线确认或发现了什么价值观？）和身份转变（你通过这个主线成为了怎样的人？）。'
      : 'In insights, include values reflection (what values did this season confirm or reveal?) and identity shifts (who did you become through this season?).'
    );
  }

  // Output schema
  sections.push(isZh
    ? `## 输出格式\n请用中文回复。\n\n${JSON_INSTRUCTION}\n\n${OUTPUT_SCHEMA}`
    : `## Output format\nReply in English.\n\n${JSON_INSTRUCTION}\n\n${OUTPUT_SCHEMA}`
  );

  return sections.join('\n\n');
}
