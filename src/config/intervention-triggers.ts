/**
 * Default Intervention Triggers Configuration
 * 干预触发器默认配置
 */

import type {
  InterventionTrigger,
  LocalizedText,
  LocalizedTextObject,
  PlannerLanguage,
} from '../types/planner';

const text = (zh: string, en: string): LocalizedTextObject => ({ zh, en });

export function resolveLocalizedText(value: LocalizedText | undefined, language: PlannerLanguage = 'zh'): string {
  if (!value) return '';
  return typeof value === 'string' ? value : value[language];
}

export const DEFAULT_TRIGGERS: InterventionTrigger[] = [
  {
    id: 'idle-2h',
    type: 'idle_too_long',
    condition: {
      metric: 'timeSinceLastCompletion',
      operator: '>',
      threshold: 120,
    },
    response: {
      level: 'nudge',
      message: text(
        '嘿，好像有一段时间没动静了。需要聊聊吗？或者只是在休息？',
        "It's been quiet for a while. Want to talk, or are you just resting?"
      ),
      escalateAfter: 30,
    },
    cooldown: 60,
    enabled: true,
  },
  {
    id: 'deadline-postponed',
    type: 'deadline_postponed_twice',
    condition: {
      metric: 'custom',
      operator: '>=',
      threshold: 2,
    },
    response: {
      level: 'strategy',
      message: text(
        '我注意到这个任务的截止日期已经推迟了好几次。我们来聊聊是什么阻碍了进展？',
        "This task's deadline has moved several times. Let's look at what's blocking progress."
      ),
      strategyPrompt: text(
        `用户有一个任务的 DDL 被推迟了多次。请帮助分析：
1. 可能的阻碍因素是什么？
2. 任务是否太大需要拆分？
3. 是否有完美主义或拖延模式？
4. 建议具体的下一步行动`,
        `A task deadline has been postponed multiple times. Help analyze:
1. Likely blockers
2. Whether the task is too large and needs breakdown
3. Whether perfectionism or procrastination is involved
4. A concrete next step`
      ),
    },
    cooldown: 180,
    enabled: true,
  },
  {
    id: 'low-daily-completion-evening',
    type: 'low_daily_completion',
    condition: {
      metric: 'todayCompletionRate',
      operator: '<',
      threshold: 60,
      timeWindow: { start: '18:00', end: '23:59' },
    },
    response: {
      level: 'strategy',
      message: text(
        '今天的进度有点落后了。我们来看看能不能调整一下计划？',
        "Today's progress is slipping. Want to adjust the plan?"
      ),
      strategyPrompt: text(
        `用户今日完成率较低，时间已是晚间。请帮助：
1. 评估剩余任务的优先级
2. 建议哪些任务今天必须完成
3. 哪些可以安全地移到明天
4. 给出具体的行动建议`,
        `Today's completion rate is low and it's already evening. Help:
1. Evaluate remaining-task priority
2. Decide what must still be finished today
3. Decide what can move to tomorrow
4. Give concrete next actions`
      ),
    },
    cooldown: 240,
    enabled: true,
  },
  {
    id: 'over-focus',
    type: 'over_focus',
    condition: {
      metric: 'overFocusScore',
      operator: '>=',
      threshold: 70,
    },
    response: {
      level: 'nudge',
      message: text(
        '你最近一直扎在一个领域里。要不要顺手检查一下其他 seasons？',
        "You've been deep in one area lately. Want to check in on your other seasons?"
      ),
      escalateAfter: 60,
    },
    cooldown: 1440,
    enabled: true,
  },
  {
    id: 'season-neglected',
    type: 'season_neglected',
    condition: {
      metric: 'neglectedSeasons',
      operator: 'has_items',
      threshold: 0,
    },
    response: {
      level: 'nudge',
      message: text(
        '有些 season 已经一周多没有动静了。要不要看一眼？',
        "Some of your seasons haven't seen activity in over a week. Want to take a look?"
      ),
      escalateAfter: 60,
    },
    cooldown: 1440,
    enabled: true,
  },
  {
    id: 'quest-at-risk',
    type: 'quest_at_risk',
    condition: {
      metric: 'atRiskQuests',
      operator: 'has_items',
      threshold: 0,
    },
    response: {
      level: 'strategy',
      message: text(
        '有些副本可能来不及按时完成了。我们需要做一些取舍决定。',
        'Some quests may not finish on time. We need to make a few tradeoff decisions.'
      ),
      strategyPrompt: text(
        `有副本处于风险状态，可能无法按时完成。请帮助用户：
1. 分析每个风险副本的情况
2. 评估是否需要剪枝（放弃或降级）
3. 如果要保留，需要什么调整
4. 使用 MoSCoW 框架帮助决策`,
        `Some quests are at risk and may not finish on time. Help the user:
1. Analyze each at-risk quest
2. Evaluate whether to prune, drop, or downgrade
3. If keeping it, explain what must change
4. Use a MoSCoW framing to support the decision`
      ),
    },
    cooldown: 360,
    enabled: true,
  },
  {
    id: 'progress-behind',
    type: 'progress_severely_behind',
    condition: {
      metric: 'overdueTasksCount',
      operator: '>=',
      threshold: 3,
    },
    response: {
      level: 'strategy',
      message: text(
        '看起来有好几个任务逾期了。我们来一起看看怎么处理。',
        "Several tasks are overdue. Let's work through how to handle them."
      ),
      strategyPrompt: text(
        `用户有多个逾期任务。请帮助：
1. 优先级排序 - 哪些最紧急
2. 哪些可以取消或推迟
3. 是否有系统性问题（任务太多？估时不准？）
4. 制定一个短期恢复计划`,
        `The user has multiple overdue tasks. Help:
1. Rank what is most urgent
2. Decide what can be canceled or delayed
3. Check for systemic issues such as overload or poor estimation
4. Build a short-term recovery plan`
      ),
    },
    cooldown: 240,
    enabled: true,
  },
  {
    id: 'quest-overdue',
    type: 'quest_overdue',
    condition: {
      metric: 'overdueQuestsCount',
      operator: '>=',
      threshold: 1,
    },
    response: {
      level: 'strategy',
      message: text(
        '有副本已经逾期了。我们来看看是延期、调整范围还是归档。',
        "A quest is overdue. Let's decide whether to extend it, cut scope, or archive it."
      ),
      strategyPrompt: text(
        `有副本已超过截止日期。请帮助用户：
1. 分析逾期原因（低估工作量？优先级问题？）
2. 评估是否值得继续投入
3. 决定延期、缩减范围还是归档
4. 如果继续，设定新的现实目标`,
        `A quest is past deadline. Help the user:
1. Analyze why it slipped
2. Evaluate whether it is still worth pursuing
3. Decide between extension, scope reduction, or archive
4. If continuing, set a realistic new target`
      ),
    },
    cooldown: 360,
    enabled: true,
  },
  {
    id: 'chapter-overdue',
    type: 'chapter_overdue',
    condition: {
      metric: 'overdueChaptersCount',
      operator: '>=',
      threshold: 1,
    },
    response: {
      level: 'strategy',
      message: text(
        '有主线章节已逾期，这可能影响整个主线的进度。',
        'A chapter is overdue, which may affect the whole season.'
      ),
      strategyPrompt: text(
        `有主线章节已超过截止日期。请帮助用户：
1. 分析章节逾期的影响
2. 评估是否需要调整主线目标
3. 重新安排章节内的副本优先级
4. 必要时缩减章节范围`,
        `A chapter is past deadline. Help the user:
1. Analyze the impact on the broader season
2. Evaluate whether the season goal needs adjustment
3. Reprioritize quests inside the chapter
4. Reduce chapter scope if necessary`
      ),
    },
    cooldown: 480,
    enabled: true,
  },
  {
    id: 'deadline-inconsistency',
    type: 'deadline_inconsistency',
    condition: {
      metric: 'inconsistentDeadlinesCount',
      operator: '>=',
      threshold: 1,
    },
    response: {
      level: 'nudge',
      message: text(
        '发现有些截止日期不太对劲。任务的 DDL 超过了上层目标的 DDL。',
        'Some deadlines look inconsistent. A task may outlive its parent deadline.'
      ),
      escalateAfter: 60,
    },
    cooldown: 240,
    enabled: true,
  },
  {
    id: 'one-two-three-afternoon',
    type: 'low_daily_completion',
    condition: {
      metric: 'weightedCompletionRate',
      operator: '<',
      threshold: 50,
      timeWindow: { start: '14:00', end: '14:30' },
    },
    response: {
      level: 'nudge',
      message: text(
        '现在下午 2 点了，你的加权完成率还不到 50%。今天最重要的创造型任务完成了吗？',
        "It's 2 PM and weighted completion is still below 50%. Is today's creative task done yet?"
      ),
      escalateAfter: 60,
    },
    cooldown: 1440,
    enabled: true,
  },
  {
    id: 'one-two-three-late-afternoon',
    type: 'low_daily_completion',
    condition: {
      metric: 'weightedCompletionRate',
      operator: '<',
      threshold: 80,
      timeWindow: { start: '16:00', end: '16:30' },
    },
    response: {
      level: 'strategy',
      message: text(
        '下午 4 点了，加权完成率还不到 80%。让我帮你看看接下来该专注什么。',
        "It's 4 PM and weighted completion is still below 80%. Let's decide what deserves focus next."
      ),
      strategyPrompt: text(
        `用户使用"一二三方法"：
- 1 个创造型任务（80% 权重）
- 2 个税收型任务（15% 权重）
- 3 个维护型任务（5% 权重）

现在是下午 4 点，加权完成率不到 80%。请帮助：
1. 确认创造型任务是否完成（最重要）
2. 如果未完成，分析阻碍
3. 评估剩余时间能完成多少
4. 建议取舍优先级`,
        `The user follows a 1-2-3 method:
- 1 creative task (80% weight)
- 2 tax tasks (15% weight)
- 3 maintenance tasks (5% weight)

It's 4 PM and weighted completion is still below 80%. Help:
1. Confirm whether the creative task is done
2. If not, analyze the blocker
3. Estimate what still fits in the remaining time
4. Recommend tradeoffs and priority`
      ),
    },
    cooldown: 1440,
    enabled: true,
  },
  {
    id: 'design-missing-deadline',
    type: 'design_missing_deadline',
    condition: {
      metric: 'custom',
      operator: '>=',
      threshold: 1,
    },
    response: {
      level: 'nudge',
      message: text(
        '有些主线、章节或副本还没有时间边界。先补齐 deadline 会更容易推进。',
        'Some seasons, chapters, or quests still have no time boundary. Adding deadlines will make execution easier.'
      ),
    },
    cooldown: 360,
    enabled: true,
  },
  {
    id: 'design-missing-breakdown',
    type: 'design_missing_breakdown',
    condition: {
      metric: 'custom',
      operator: '>=',
      threshold: 1,
    },
    response: {
      level: 'strategy',
      message: text(
        '有些设计还停留在目标层，没有拆到可执行层。建议先补 breakdown 再推进。',
        'Some designs are still goal-level and not actionable yet. Fill in the breakdown before pushing ahead.'
      ),
    },
    cooldown: 360,
    enabled: true,
  },
  {
    id: 'design-timebox-misaligned',
    type: 'design_timebox_misaligned',
    condition: {
      metric: 'custom',
      operator: '>=',
      threshold: 1,
    },
    response: {
      level: 'strategy',
      message: text(
        '当前有章节或副本的时间盒不合理，可能会影响后续执行质量。',
        'Some chapter or quest timeboxes look unrealistic and may hurt execution quality.'
      ),
    },
    cooldown: 360,
    enabled: true,
  },
  {
    id: 'design-generation-failed',
    type: 'design_generation_failed',
    condition: {
      metric: 'custom',
      operator: '>=',
      threshold: 1,
    },
    response: {
      level: 'nudge',
      message: text(
        '最近有 AI 设计生成失败的记录，建议回到对应实体继续补 feedback。',
        'Recent AI design generation failed. Revisit the related entity and add more feedback.'
      ),
    },
    cooldown: 240,
    enabled: true,
  },
];

export const OFFLINE_TEMPLATES = {
  worry_vs_facts: {
    trigger: ['焦虑', '担心', '害怕', '压力', '紧张', 'worry', 'worried', 'anxious', 'stress', 'stressed'],
    response: text(
      `我注意到你可能有些担忧。让我们试试 "Worry vs Facts" 练习。

**写下你的担忧**：
_________________________

**这是事实还是想象？**
- 这个担忧有证据支持吗？
- 最坏的情况真的会发生吗？
- 有没有其他可能的解释？

**如果担忧成真，你能做什么？**
- 第一步是什么？
- 你之前是怎么处理类似情况的？

**此刻你可以控制的是什么？**
_________________________

有时候把担忧写下来，就会发现它没那么可怕。`,
      `It sounds like worry might be showing up. Try this "Worry vs Facts" exercise.

**Write the worry down**:
_________________________

**Is it fact or imagination?**
- What evidence supports it?
- Is the worst case actually likely?
- What other explanations exist?

**If it did happen, what could you do?**
- What would step one be?
- How have you handled similar situations before?

**What can you control right now?**
_________________________

Sometimes writing the worry down makes it feel smaller.`
    ),
  },
  five_minute_start: {
    trigger: ['不想做', '拖延', '太难', '没动力', '懒', '不想', 'procrastinate', 'procrastinating', 'too hard', 'no motivation', 'stuck starting'],
    response: text(
      `我懂，有时候开始是最难的部分。试试 "5 分钟起步法"？

**只承诺 5 分钟**
- 设个 5 分钟的计时器
- 就做 5 分钟，然后可以停下来
- 没有压力，没有期待

**选一个最小的第一步**
- 打开文档？
- 写一句话？
- 找到需要的资料？

通常，开始之后会比想象中容易。
但如果 5 分钟后还是不想做，那也完全 OK。

你想试试吗？`,
      `Starting is often the hardest part. Try the "5-minute start" method.

**Only commit to 5 minutes**
- Set a 5-minute timer
- Work for 5 minutes, then allow yourself to stop
- No pressure, no expectation

**Pick the smallest first step**
- Open the doc?
- Write one sentence?
- Gather the needed material?

Once you start, it often gets easier.
And if you still don't want to continue after 5 minutes, that's fine too.

Want to try it?`
    ),
  },
  blocker_checklist: {
    trigger: ['卡住', '不知道', '怎么办', '困惑', '迷茫', 'stuck', 'blocked', 'confused', 'not sure', 'what do i do'],
    response: text(
      `让我们检查一下常见的阻碍因素。

□ **任务太大？** → 能拆成更小的步骤吗？
□ **不清楚下一步？** → 具体要做什么？
□ **缺少信息？** → 需要问谁或查什么？
□ **精力不足？** → 需要先休息一下吗？
□ **完美主义？** → "完成"比"完美"更重要
□ **害怕失败？** → 最坏的情况是什么？
□ **外部依赖？** → 在等谁？能催一下吗？

哪一个最符合你的情况？`,
      `Let's run through the common blockers.

□ **Task too big?** → Can it be split smaller?
□ **Next step unclear?** → What exactly needs doing?
□ **Missing information?** → Who or what do you need?
□ **Low energy?** → Do you need rest first?
□ **Perfectionism?** → Done matters more than perfect
□ **Fear of failure?** → What's the realistic worst case?
□ **External dependency?** → Who are you waiting on?

Which one fits best?`
    ),
  },
  energy_check: {
    trigger: ['累', '困', '没精神', '疲惫', '想睡', 'tired', 'exhausted', 'sleepy', 'low energy', 'drained'],
    response: text(
      `看起来精力有点低。让我们做个快速检查。

**身体状态**
- 上次吃东西是什么时候？
- 喝够水了吗？
- 需要站起来活动一下吗？

**休息需求**
- 昨晚睡够了吗？
- 需要小睡 15 分钟吗？
- 或者出去走走？

**调整计划**
- 现在的精力适合做什么任务？
- 有没有更轻松的任务可以先做？

有时候最高效的做法是先照顾好自己。`,
      `Your energy looks low. Let's do a quick check.

**Body state**
- When did you last eat?
- Have you had enough water?
- Do you need to stand up and move?

**Rest need**
- Did you sleep enough last night?
- Would a 15-minute nap help?
- Or maybe a short walk?

**Plan adjustment**
- What kind of task fits your current energy?
- Is there an easier task to start with?

Sometimes the most effective move is to take care of yourself first.`
    ),
  },
  assistant_unavailable: {
    trigger: [],
    response: text(
      `AI 助手暂时不可用，但我仍然可以给你本地建议。

你可以：
1. 告诉我你的感受，我会尽力帮忙
2. 试试上面的自我分析工具
3. 等网络恢复后再继续深入分析

现在有什么我能帮到你的吗？`,
      `The AI assistant is temporarily unavailable, but I can still offer local guidance.

You can:
1. Tell me what you're dealing with and I'll help
2. Try one of the self-check tools above
3. Wait for the network to recover for deeper analysis

What would help right now?`
    ),
  },
  encouragement: {
    trigger: ['做不到', '失败', '放弃', '太差', '不行', "can't do it", 'failed', 'give up', 'not good enough', 'i suck'],
    response: text(
      `嘿，我听到了你的挫败感。

提醒你几件事：
- 你已经走到这里了，这本身就很重要
- 进步不是直线的，起伏很正常
- 一次失败不代表永远失败
- 休息一下，再试一次也完全可以

你愿意告诉我具体发生了什么吗？`,
      `I can hear the frustration.

A few reminders:
- You've already made it this far
- Progress is not linear
- One failure is not permanent failure
- Resting and trying again is allowed

Want to tell me what happened?`
    ),
  },
};

export type OfflineTemplateKey = keyof typeof OFFLINE_TEMPLATES;
