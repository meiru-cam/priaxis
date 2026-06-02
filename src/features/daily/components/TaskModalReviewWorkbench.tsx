import { useMemo, useState, useEffect } from 'react';
import styled from 'styled-components';
import { TaskFormModal } from './TaskFormModal';
import type { CustomTask, MainQuest, Season } from '../../../types/task';

type DesignPreset = 'conservative' | 'balanced' | 'aggressive';
type ReviewScenario = 'create' | 'edit' | 'linked';

interface ChecklistState {
  id: string;
  label: string;
  checked: boolean;
}

const Page = styled.div`
  display: grid;
  gap: 16px;
  max-width: 1100px;
  margin: 0 auto;
`;

const Card = styled.section`
  background: ${({ theme }) => theme.colors.bg.secondary};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 10px;
  padding: 16px;
`;

const Title = styled.h2`
  margin: 0 0 8px;
  font-size: ${({ theme }) => theme.typography.sizes.lg};
  color: ${({ theme }) => theme.colors.text.primary};
`;

const Description = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.colors.text.secondary};
  line-height: 1.55;
`;

const Toolbar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 12px;
`;

const Button = styled.button<{ $active?: boolean }>`
  border: 1px solid ${({ theme, $active }) =>
    $active ? theme.colors.accent.purple : theme.colors.border.secondary};
  background: ${({ theme, $active }) =>
    $active ? `${theme.colors.accent.purple}22` : theme.colors.bg.primary};
  color: ${({ theme }) => theme.colors.text.primary};
  border-radius: 8px;
  padding: 8px 12px;
  cursor: pointer;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
`;

const MetaText = styled.div`
  margin-top: 10px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const Checklist = styled.div`
  display: grid;
  gap: 8px;
  margin-top: 12px;
`;

const ChecklistItem = styled.label`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const JsonPreview = styled.pre`
  margin: 12px 0 0;
  padding: 10px;
  border-radius: 8px;
  border: 1px solid ${({ theme }) => theme.colors.border.secondary};
  background: ${({ theme }) => theme.colors.bg.primary};
  color: ${({ theme }) => theme.colors.text.secondary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  overflow: auto;
`;

const CHECKLIST_STORAGE_KEY = 'task-modal-review-checklist:v2';

const PRESET_DESC: Record<DesignPreset, string> = {
  conservative: 'A 保守: 最小改动，保持现有结构，仅修正明显视觉问题。',
  balanced: 'B 平衡: 标题层级简化 + 关键字段放大，可读性与密度平衡。',
  aggressive: 'C 激进: 高密度卡片布局，强调信息扫描速度。',
};

const DEFAULT_CHECKLIST: ChecklistState[] = [
  { id: 'hierarchy', label: '信息层级清晰，无重复标题噪音', checked: false },
  { id: 'flow', label: '创建/编辑/挂接主线三种场景都能流畅完成', checked: false },
  { id: 'theme', label: '浅色/深色模式下可读性一致', checked: false },
  { id: 'keyboard', label: '键盘快捷键行为符合预期（保存/新增条目）', checked: false },
];

const mockSeasons: Season[] = [
  {
    id: 'season-1',
    name: '找全职工作',
    description: '从准备到拿到 offer',
    category: 'career',
    values: ['career'],
    startDate: '2026-03-01',
    endDate: '2026-08-31',
    status: 'active',
    createdAt: '2026-03-01T00:00:00.000Z',
  },
];

const mockMainQuests: MainQuest[] = [
  {
    id: 'quest-1',
    title: '完成 20 次高质量投递',
    createdAt: '2026-03-02T00:00:00.000Z',
    progressType: 'custom',
    progress: 15,
    progressCurrent: 3,
    progressTotal: 20,
    progressUnit: '次',
    status: 'active',
    deadline: '2026-04-10',
    important: true,
    seasonId: 'season-1',
    context: '聚焦前端岗位',
    definitionOfDone: '至少 20 次定制化投递',
  },
];

const mockTask: CustomTask = {
  id: 'task-1',
  name: '优化简历项目描述',
  completed: false,
  status: 'todo',
  createdAt: '2026-03-05T00:00:00.000Z',
  linkType: 'season',
  linkedSeasonId: 'season-1',
  important: true,
  effort: 'medium',
  taskType: 'creative',
  deadline: '2026-03-08',
  context: '突出结果导向指标',
  motivation: '完成后可以看一集剧',
  checklist: [
    { id: 'c1', text: '补充 3 个量化成果', completed: false },
    { id: 'c2', text: '统一技术栈描述格式', completed: false },
  ],
};

export function TaskModalReviewWorkbench() {
  const [isOpen, setIsOpen] = useState(false);
  const [preset, setPreset] = useState<DesignPreset>('balanced');
  const [scenario, setScenario] = useState<ReviewScenario>('edit');
  const [checklist, setChecklist] = useState<ChecklistState[]>(() => {
    try {
      const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY);
      if (!raw) return DEFAULT_CHECKLIST;
      const parsed = JSON.parse(raw) as ChecklistState[];
      if (!Array.isArray(parsed)) return DEFAULT_CHECKLIST;
      return parsed;
    } catch {
      return DEFAULT_CHECKLIST;
    }
  });
  const [lastSubmit, setLastSubmit] = useState<Partial<CustomTask> | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checklist));
    } catch {
      // ignore storage failures
    }
  }, [checklist]);

  const modalProps = useMemo(() => {
    if (scenario === 'create') {
      return { task: null as CustomTask | null, defaultLinkType: 'none' as const, defaultLinkedMainQuestId: null };
    }
    if (scenario === 'linked') {
      return { task: null as CustomTask | null, defaultLinkType: 'mainQuest' as const, defaultLinkedMainQuestId: 'quest-1' };
    }
    return { task: mockTask, defaultLinkType: undefined, defaultLinkedMainQuestId: null };
  }, [scenario]);

  return (
    <Page>
      <Card>
        <Title>Task Modal Review Workbench</Title>
        <Description>
          这个页面用于减少来回沟通的低效循环。先选视觉方案，再用固定场景验收，最后一次性收敛改动。
        </Description>
        <Toolbar>
          <Button $active={preset === 'conservative'} onClick={() => setPreset('conservative')}>A 保守</Button>
          <Button $active={preset === 'balanced'} onClick={() => setPreset('balanced')}>B 平衡</Button>
          <Button $active={preset === 'aggressive'} onClick={() => setPreset('aggressive')}>C 激进</Button>
        </Toolbar>
        <MetaText>{PRESET_DESC[preset]}</MetaText>
      </Card>

      <Card>
        <Title>Scenario</Title>
        <Description>固定三种场景，避免“这次是某个特殊数据”的偏差。</Description>
        <Toolbar>
          <Button $active={scenario === 'create'} onClick={() => setScenario('create')}>创建任务</Button>
          <Button $active={scenario === 'edit'} onClick={() => setScenario('edit')}>编辑任务</Button>
          <Button $active={scenario === 'linked'} onClick={() => setScenario('linked')}>带主线预设</Button>
          <Button onClick={() => setIsOpen(true)}>打开 Task Modal</Button>
        </Toolbar>
      </Card>

      <Card>
        <Title>Acceptance Checklist</Title>
        <Description>每轮评审都用同一套标准，减少主观描述。</Description>
        <Checklist>
          {checklist.map((item) => (
            <ChecklistItem key={item.id}>
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => {
                  setChecklist((prev) =>
                    prev.map((entry) => (entry.id === item.id ? { ...entry, checked: e.target.checked } : entry))
                  );
                }}
              />
              {item.label}
            </ChecklistItem>
          ))}
        </Checklist>
      </Card>

      <Card>
        <Title>Last Submit Payload</Title>
        <Description>用于确认 UI 改动没有影响提交数据结构。</Description>
        <JsonPreview>{JSON.stringify(lastSubmit, null, 2) || 'No submission yet.'}</JsonPreview>
      </Card>

      <TaskFormModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        onSubmit={(payload) => {
          setLastSubmit(payload);
          setIsOpen(false);
        }}
        task={modalProps.task}
        mainQuests={mockMainQuests}
        seasons={mockSeasons}
        defaultLinkType={modalProps.defaultLinkType}
        defaultLinkedMainQuestId={modalProps.defaultLinkedMainQuestId}
      />
    </Page>
  );
}

export default TaskModalReviewWorkbench;
