import { useState } from 'react';
import styled from 'styled-components';

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 999;
`;

const Card = styled.div`
  position: absolute;
  top: 48px;
  right: 16px;
  width: 320px;
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 12px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  z-index: 1000;
  overflow: hidden;
`;

const TabBar = styled.div`
  display: flex;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

const Tab = styled.button<{ $active: boolean }>`
  flex: 1;
  padding: 10px 8px;
  border: none;
  background: ${({ theme, $active }) =>
    $active ? theme.colors.bg.card : theme.colors.bg.secondary};
  color: ${({ theme, $active }) =>
    $active ? theme.colors.accent.purple : theme.colors.text.secondary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: ${({ $active }) => ($active ? 600 : 400)};
  cursor: pointer;
  border-bottom: 2px solid ${({ $active }) =>
    $active ? '#8b5cf6' : 'transparent'};
  transition: all 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bg.tertiary};
  }
`;

const Content = styled.div`
  padding: 12px;
`;

const CommandRow = styled.button`
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border: none;
  background: transparent;
  border-radius: 6px;
  cursor: pointer;
  text-align: left;
  transition: background 0.15s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bg.tertiary};
  }

  &:active {
    background: ${({ theme }) => theme.colors.bg.secondary};
  }
`;

const CommandName = styled.span`
  font-family: monospace;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.accent.purple};
  font-weight: 600;
  min-width: 80px;
`;

const CommandDesc = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const CopiedToast = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.accent.purple};
  margin-left: auto;
`;

const Footer = styled.div`
  padding: 8px 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  text-align: center;
`;

type TabId = 'priaxis' | 'vault' | 'practice';

const TABS: { id: TabId; label: string }[] = [
  { id: 'priaxis', label: 'Priaxis' },
  { id: 'vault', label: 'Vault' },
  { id: 'practice', label: 'Practice' },
];

const COMMANDS: Record<TabId, { name: string; desc: string }[]> = {
  priaxis: [
    { name: '/coach', desc: 'Start coaching' },
    { name: '/review', desc: 'Daily reflection' },
    { name: '/plan', desc: 'Plan goals' },
  ],
  vault: [
    { name: '/ingest', desc: 'Add paper/article' },
    { name: '/lint', desc: 'Check vault health' },
    { name: '/apply', desc: 'Job application' },
  ],
  practice: [
    { name: '/practice', desc: 'ML exercises' },
    { name: '/study', desc: 'Guided study' },
    { name: '/leetcode', desc: 'LeetCode coaching' },
  ],
};

interface ClaudeCodeHintCardProps {
  onClose: () => void;
}

export function ClaudeCodeHintCard({ onClose }: ClaudeCodeHintCardProps) {
  const [activeTab, setActiveTab] = useState<TabId>('priaxis');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const handleCopy = (cmd: string) => {
    navigator.clipboard.writeText(cmd);
    setCopiedCmd(cmd);
    setTimeout(() => setCopiedCmd(null), 1500);
  };

  return (
    <>
      <Overlay onClick={onClose} />
      <Card>
        <TabBar>
          {TABS.map((tab) => (
            <Tab
              key={tab.id}
              $active={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </Tab>
          ))}
        </TabBar>
        <Content>
          {COMMANDS[activeTab].map((cmd) => (
            <CommandRow key={cmd.name} onClick={() => handleCopy(cmd.name)}>
              <CommandName>{cmd.name}</CommandName>
              <CommandDesc>{cmd.desc}</CommandDesc>
              {copiedCmd === cmd.name && <CopiedToast>Copied!</CopiedToast>}
            </CommandRow>
          ))}
        </Content>
        <Footer>Open in terminal or Claude Code desktop app</Footer>
      </Card>
    </>
  );
}
