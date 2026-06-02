import { useState, type ReactNode } from 'react';
import styled from 'styled-components';

interface AccordionSectionProps {
  title: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
  meta?: ReactNode;
}

const Section = styled.details`
  background: ${({ theme }) => theme.colors.bg.secondary};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 12px;
  padding: 0;
  margin-bottom: 12px;
  overflow: hidden;
`;

const Summary = styled.summary`
  list-style: none;
  cursor: pointer;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
  user-select: none;

  &::-webkit-details-marker {
    display: none;
  }

  &:hover {
    background: ${({ theme }) => theme.colors.bg.tertiary};
  }
`;

const Caret = styled.span<{ $open: boolean }>`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  transition: transform 0.2s ease;
  transform: rotate(${({ $open }) => ($open ? 90 : 0)}deg);
  display: inline-block;
`;

const TitleSlot = styled.span`
  flex: 1;
  display: flex;
  align-items: center;
  gap: 8px;
`;

const MetaSlot = styled.span`
  font-size: ${({ theme }) => theme.typography.sizes.xs};
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-weight: 400;
`;

const Body = styled.div`
  padding: 12px 16px 16px;
  border-top: 1px solid ${({ theme }) => theme.colors.border.primary};
`;

export function AccordionSection({ title, defaultOpen = false, children, meta }: AccordionSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Section open={open}>
      <Summary
        onClick={(e) => {
          e.preventDefault();
          setOpen((v) => !v);
        }}
      >
        <TitleSlot>
          <Caret $open={open}>▶</Caret>
          {title}
        </TitleSlot>
        {meta && <MetaSlot>{meta}</MetaSlot>}
      </Summary>
      {open && <Body>{children}</Body>}
    </Section>
  );
}

export default AccordionSection;
