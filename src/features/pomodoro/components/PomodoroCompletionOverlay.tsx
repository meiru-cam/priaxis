import { useTranslation } from '../../../lib/i18n/useTranslation';
import greatImg from '../../../assets/great.jpeg';
import {
  ActionBtn,
  ButtonGroup,
  CompletionCard,
  CompletionImage,
  CompletionMessage,
  CompletionTitle,
  Overlay,
} from './PomodoroWidget.styles';

interface PomodoroCompletionOverlayProps {
  onContinue: () => void;
  onBreak: () => void;
  onDone: () => void;
}

export function PomodoroCompletionOverlay({
  onContinue,
  onBreak,
  onDone,
}: PomodoroCompletionOverlayProps) {
  const { t } = useTranslation();
  return (
    <Overlay>
      <CompletionCard>
        <CompletionImage src={greatImg} alt={t('pomodoro.widget.great_job_alt')} />
        <CompletionTitle>{t('pomodoro.complete.title')}</CompletionTitle>
        <CompletionMessage>{t('pomodoro.complete.message')}</CompletionMessage>
        <ButtonGroup>
          <ActionBtn $variant="primary" onClick={onContinue}>
            {t('pomodoro.complete.continue')}
          </ActionBtn>
          <ActionBtn $variant="secondary" onClick={onBreak}>
            {t('pomodoro.complete.break')}
          </ActionBtn>
          <ActionBtn $variant="outline" onClick={onDone}>
            {t('pomodoro.complete.done')}
          </ActionBtn>
        </ButtonGroup>
      </CompletionCard>
    </Overlay>
  );
}
