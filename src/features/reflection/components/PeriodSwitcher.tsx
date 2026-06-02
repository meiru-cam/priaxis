import { useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { useUIStore } from '../../../stores/ui-store';
import type { ReflectionSwitcherPeriod } from '../../../types/reflection';
import { useTranslation } from '../../../lib/i18n/useTranslation';

const ORDER: ReflectionSwitcherPeriod[] = ['week', 'month', 'quarter', 'year'];
const ZH: Record<ReflectionSwitcherPeriod, string> = { week: '周', month: '月', quarter: '季', year: '年' };

const isValidPeriod = (v: string | null): v is ReflectionSwitcherPeriod =>
  v !== null && (ORDER as readonly string[]).includes(v);

const Wrap = styled.div<{ $compact?: boolean }>`
  display: inline-flex;
  padding: ${({ $compact }) => ($compact ? '2px' : '3px')};
  background: ${({ theme }) => theme.colors.bg.card};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: ${({ $compact }) => ($compact ? '8px' : '10px')};
  gap: 2px;
`;

const Btn = styled.button<{ $active: boolean; $compact?: boolean }>`
  background: ${({ $active, theme }) => ($active ? theme.colors.accent.purple : 'transparent')};
  color: ${({ $active, theme }) => ($active ? theme.colors.text.inverse : theme.colors.text.secondary)};
  border: none;
  padding: ${({ $compact }) => ($compact ? '5px 10px' : '8px 16px')};
  font-family: ${({ theme }) => theme.typography.fontFamily};
  font-size: ${({ theme, $compact }) => ($compact ? theme.typography.sizes.xs : theme.typography.sizes.sm)};
  font-weight: 500;
  line-height: 1;
  border-radius: ${({ $compact }) => ($compact ? '5px' : '7px')};
  cursor: pointer;
  box-shadow: ${({ $active, theme }) => ($active ? theme.shadows.sm : 'none')};

  & .zh {
    display: block;
    font-size: ${({ theme }) => theme.typography.sizes.xs};
    opacity: 0.7;
    font-weight: 400;
    margin-top: 2px;
    letter-spacing: 0.04em;
  }
`;

interface PeriodSwitcherProps {
  compact?: boolean;
}

export function PeriodSwitcher({ compact = false }: PeriodSwitcherProps = {}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const lastPeriod = useUIStore((s) => s.lastReflectionPeriod);
  const setLast = useUIStore((s) => s.setLastReflectionPeriod);
  const language = useUIStore((s) => s.language);

  const raw = params.get('period');
  const active: ReflectionSwitcherPeriod = isValidPeriod(raw) ? raw : lastPeriod;

  // Sync URL → ui-store on every change
  useEffect(() => {
    if (active !== lastPeriod) setLast(active);
  }, [active, lastPeriod, setLast]);

  const setActive = useCallback(
    (p: ReflectionSwitcherPeriod) => {
      const next = new URLSearchParams(params);
      next.set('period', p);
      setParams(next, { replace: true });
    },
    [params, setParams],
  );

  // Self-heal invalid URL params (e.g., /reflection?period=banana)
  useEffect(() => {
    if (raw !== null && !isValidPeriod(raw)) {
      const next = new URLSearchParams(params);
      next.set('period', active);
      setParams(next, { replace: true });
    }
  }, [raw, active, params, setParams]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      const idx = ORDER.indexOf(active);
      const next =
        e.key === 'ArrowRight'
          ? ORDER[Math.min(ORDER.length - 1, idx + 1)]
          : ORDER[Math.max(0, idx - 1)];
      if (next !== active) setActive(next);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [active, setActive]);

  return (
    <Wrap role="group" aria-label={t('reflection.switcher.aria')} $compact={compact}>
      {ORDER.map((p) => (
        <Btn
          key={p}
          $active={p === active}
          $compact={compact}
          aria-pressed={p === active}
          onClick={() => setActive(p)}
          type="button"
        >
          {compact ? p[0].toUpperCase() : p[0].toUpperCase() + p.slice(1)}
          {!compact && language === 'zh' && <span className="zh">{ZH[p]}</span>}
        </Btn>
      ))}
    </Wrap>
  );
}
