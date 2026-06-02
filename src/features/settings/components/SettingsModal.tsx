/**
 * SettingsModal Component
 * Centralized settings for Appearance and Data Management
 */

import { useState, useEffect } from 'react';
import styled from 'styled-components';
import { ingestFromVault, exportToVault } from '../../../services/obsidian-sync-service';
import { Modal } from '../../../components/ui';
import { MODAL_DESIGN_TOKENS } from '../../../styles/modalFormTokens';
import { useUIStore, useGameStore } from '../../../stores';
import { selectDailyRewardText, selectDailyThresholds } from '../../../stores/selectors';
import { useTranslation } from '../../../lib/i18n/useTranslation';
import {
    getStorageSize,
    formatBytes,
} from '../../../services/data-export';
import type { FontSize } from '../../../stores/ui-store';
import { DEFAULT_DAILY_THRESHOLDS } from '../../../lib/daily-reward-threshold';

interface SettingsModalProps {
    isOpen: boolean;
    onClose: () => void;
}

type LightThemeVariant = 'solarized';
type DarkThemeVariant = 'solarized' | 'tomorrow' | 'vscode';

const ModalContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 16px;
`;

const Section = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const SectionTitle = styled.h3`
  font-size: ${MODAL_DESIGN_TOKENS.section.titleSize};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text.primary};
  margin: 0;
  padding-bottom: 8px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border.secondary};
`;

const SettingRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const Label = styled.label`
  font-size: ${MODAL_DESIGN_TOKENS.field.labelSize};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const Select = styled.select`
  min-height: ${MODAL_DESIGN_TOKENS.field.controlHeight};
  padding: 8px 12px;
  border-radius: ${MODAL_DESIGN_TOKENS.field.controlRadius};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  background: ${({ theme }) => theme.colors.input.bg};
  color: ${({ theme }) => theme.colors.input.text};
  font-size: ${MODAL_DESIGN_TOKENS.field.controlFontSize};
  outline: none;

  &:focus {
    border-color: ${({ theme }) => theme.colors.accent.primary};
  }
`;

const TextInput = styled.input`
  width: 260px;
  max-width: 60%;
  min-height: ${MODAL_DESIGN_TOKENS.field.controlHeight};
  padding: 8px 10px;
  border-radius: ${MODAL_DESIGN_TOKENS.field.controlRadius};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  background: ${({ theme }) => theme.colors.input.bg};
  color: ${({ theme }) => theme.colors.input.text};
  font-size: ${MODAL_DESIGN_TOKENS.field.controlFontSize};
  outline: none;

  &:focus {
    border-color: ${({ theme }) => theme.colors.accent.primary};
  }
`;


const StorageUsageText = styled.div`
  font-size: ${MODAL_DESIGN_TOKENS.field.controlFontSize};
  color: ${({ theme }) => theme.colors.text.secondary};
`;

const SyncButton = styled.button`
  padding: 8px 16px;
  border: 1px solid ${({ theme }) => theme.colors.accent.purple};
  border-radius: 6px;
  background: transparent;
  color: ${({ theme }) => theme.colors.accent.purple};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s;

  &:hover {
    background: ${({ theme }) => theme.colors.accent.purple};
    color: #fff;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const SyncStatus = styled.div`
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
  padding: 4px 0;
`;

const SyncButtonRow = styled.div`
  display: flex;
  gap: 8px;
  align-items: center;
`;

const CriteriaRow = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: nowrap;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  color: ${({ theme }) => theme.colors.text.tertiary};
`;

const CriteriaChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: ${({ theme }) => theme.colors.bg.secondary};
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 5px;
  padding: 2px 8px;
`;

const ChipNumber = styled.input`
  width: 28px;
  border: none;
  background: transparent;
  color: ${({ theme }) => theme.colors.accent.purple};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 600;
  text-align: center;
  outline: none;
  padding: 0;
  &::-webkit-inner-spin-button, &::-webkit-outer-spin-button { opacity: 1; }
`;

const SaveRow = styled.div`
  display: flex;
  gap: 6px;
  justify-content: flex-end;
  margin-top: 4px;
`;

const SaveButton = styled.button`
  padding: 4px 14px;
  border: none;
  border-radius: 5px;
  background: ${({ theme }) => theme.colors.accent.purple};
  color: #fff;
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  font-weight: 500;
  cursor: pointer;
  transition: opacity 0.15s;
  &:hover { opacity: 0.85; }
`;

const CancelButton = styled.button`
  padding: 4px 12px;
  border: 1px solid ${({ theme }) => theme.colors.border.primary};
  border-radius: 5px;
  background: transparent;
  color: ${({ theme }) => theme.colors.text.tertiary};
  font-size: ${({ theme }) => theme.typography.sizes.sm};
  cursor: pointer;
  &:hover { color: ${({ theme }) => theme.colors.text.secondary}; }
`;

export function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
    const lightVariant = useUIStore((s) => s.lightThemeVariant);
    const darkVariant = useUIStore((s) => s.darkThemeVariant);
    const setLightVariant = useUIStore((s) => s.setLightThemeVariant);
    const setDarkVariant = useUIStore((s) => s.setDarkThemeVariant);
    const setLanguage = useUIStore((s) => s.setLanguage);
    const fontSize = useUIStore((s) => s.fontSize);
    const setFontSize = useUIStore((s) => s.setFontSize);
    const dailyRewardText = useGameStore(selectDailyRewardText);
    const dailyThresholds = useGameStore(selectDailyThresholds);
    const setDailyRewardText = useGameStore((s) => s.setDailyRewardText);
    const setDailyThresholds = useGameStore((s) => s.setDailyThresholds);
    const { t, language } = useTranslation();

    // Buffered local state for the Daily Reward section — only committed on Save.
    const [localRewardText, setLocalRewardText] = useState(dailyRewardText);
    const [localThresholds, setLocalThresholds] = useState(dailyThresholds ?? DEFAULT_DAILY_THRESHOLDS);

    // Re-sync local state only when the modal transitions to open, so in-progress
    // edits are not overwritten by background store updates while the modal is open.
    useEffect(() => {
        if (isOpen) {
            setLocalRewardText(dailyRewardText);
            setLocalThresholds(dailyThresholds ?? DEFAULT_DAILY_THRESHOLDS);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const handleSaveDailyReward = () => {
        setDailyRewardText(localRewardText);
        setDailyThresholds(localThresholds);
        onClose();
    };

    const handleCancelDailyReward = () => {
        setLocalRewardText(dailyRewardText);
        setLocalThresholds(dailyThresholds ?? DEFAULT_DAILY_THRESHOLDS);
        onClose();
    };

    // Storage stats for Data section preview
    const storageSize = getStorageSize();

    const [syncing, setSyncing] = useState(false);
    const [syncResult, setSyncResult] = useState<string | null>(null);

    const handleImport = async () => {
        setSyncing(true);
        setSyncResult(null);
        try {
            const result = await ingestFromVault();
            setSyncResult(
                `Scanned ${result.notesScanned} notes: ${result.nodesCreated} created, ${result.nodesSkipped} skipped` +
                    (result.errors.length > 0 ? `. ${result.errors.length} errors.` : ''),
            );
        } catch (err) {
            setSyncResult(`Import failed: ${String(err)}`);
        } finally {
            setSyncing(false);
        }
    };

    const handleExport = async () => {
        setSyncing(true);
        setSyncResult(null);
        try {
            const result = await exportToVault();
            setSyncResult(
                `Exported: ${result.notesCreated} notes created` +
                    (result.errors.length > 0 ? `. ${result.errors.length} errors.` : ''),
            );
        } catch (err) {
            setSyncResult(`Export failed: ${String(err)}`);
        } finally {
            setSyncing(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={t('settings.title')} size="sm">
            <ModalContent>
                {/* Appearance Section */}
                <Section>
                    <SectionTitle>{t('settings.appearance')}</SectionTitle>

                    <SettingRow>
                        <Label htmlFor="settings-theme-light">{t('settings.theme_light')}</Label>
                        <Select
                            id="settings-theme-light"
                            name="lightTheme"
                            value={lightVariant}
                            onChange={(e) => setLightVariant(e.target.value as LightThemeVariant)}
                        >
                            <option value="solarized">Solarized Light</option>
                        </Select>
                    </SettingRow>

                    <SettingRow>
                        <Label htmlFor="settings-theme-dark">{t('settings.theme_dark')}</Label>
                        <Select
                            id="settings-theme-dark"
                            name="darkTheme"
                            value={darkVariant}
                            onChange={(e) => setDarkVariant(e.target.value as DarkThemeVariant)}
                        >
                            <option value="solarized">Solarized Dark</option>
                            <option value="tomorrow">Tomorrow Night Blue</option>
                            <option value="vscode">Visual Studio Dark</option>
                        </Select>
                    </SettingRow>

                    <SettingRow>
                        <Label htmlFor="settings-language">{t('settings.language')}</Label>
                        <Select
                            id="settings-language"
                            name="language"
                            value={language}
                            onChange={(e) => setLanguage(e.target.value as 'en' | 'zh')}
                        >
                            <option value="en">English</option>
                            <option value="zh">中文</option>
                        </Select>
                    </SettingRow>

                    <SettingRow>
                        <Label htmlFor="settings-font-size">{t('settings.font_size')}</Label>
                        <Select
                            id="settings-font-size"
                            name="fontSize"
                            value={fontSize}
                            onChange={(e) => setFontSize(e.target.value as FontSize)}
                        >
                            <option value="small">{t('settings.font_size_small')}</option>
                            <option value="normal">{t('settings.font_size_normal')}</option>
                            <option value="large">{t('settings.font_size_large')}</option>
                        </Select>
                    </SettingRow>
                </Section>

                <Section>
                    <SectionTitle>{t('settings.daily_reward.label')}</SectionTitle>
                    <CriteriaRow>
                        <span>{t('settings.daily_reward.productive_day')}</span>
                        <CriteriaChip>
                            <ChipNumber
                                type="number"
                                min={0}
                                value={localThresholds.creative}
                                onChange={(e) => setLocalThresholds({ ...localThresholds, creative: Math.max(0, Number(e.target.value) || 0) })}
                            />
                            <span>{t('settings.daily_reward.creative')}</span>
                        </CriteriaChip>
                        <span>+</span>
                        <CriteriaChip>
                            <ChipNumber
                                type="number"
                                min={0}
                                value={localThresholds.maintenance}
                                onChange={(e) => setLocalThresholds({ ...localThresholds, maintenance: Math.max(0, Number(e.target.value) || 0) })}
                            />
                            <span>{t('settings.daily_reward.maintenance')}</span>
                        </CriteriaChip>
                        <span>+</span>
                        <CriteriaChip>
                            <ChipNumber
                                type="number"
                                min={0}
                                value={localThresholds.habits}
                                onChange={(e) => setLocalThresholds({ ...localThresholds, habits: Math.max(0, Number(e.target.value) || 0) })}
                            />
                            <span>{t('settings.daily_reward.habits')}</span>
                        </CriteriaChip>
                    </CriteriaRow>
                    <SettingRow>
                        <Label htmlFor="settings-daily-reward-text">{t('reward.label')}</Label>
                        <TextInput
                            id="settings-daily-reward-text"
                            name="daily_reward_text"
                            type="text"
                            value={localRewardText}
                            placeholder="drink 1 milk tea"
                            onChange={(e) => setLocalRewardText(e.target.value)}
                        />
                    </SettingRow>
                    <SaveRow>
                        <CancelButton type="button" onClick={handleCancelDailyReward}>{t('common.cancel')}</CancelButton>
                        <SaveButton type="button" onClick={handleSaveDailyReward}>{t('common.save')}</SaveButton>
                    </SaveRow>
                </Section>

                <Section>
                    <SectionTitle>Obsidian Sync</SectionTitle>

                    <SettingRow>
                        <Label>Vault Sync</Label>
                        <SyncButtonRow>
                            <SyncButton onClick={handleImport} disabled={syncing}>
                                {syncing ? 'Syncing...' : 'Import from Vault'}
                            </SyncButton>
                            <SyncButton onClick={handleExport} disabled={syncing}>
                                {syncing ? 'Syncing...' : 'Export to Vault'}
                            </SyncButton>
                        </SyncButtonRow>
                    </SettingRow>

                    {syncResult && <SyncStatus>{syncResult}</SyncStatus>}
                </Section>

                {/* Data Section Link/Preview */}
                <Section>
                    <SectionTitle>{t('settings.data')}</SectionTitle>
                    <SettingRow>
                        <StorageUsageText>
                            {t('settings.storage_usage').replace('{size}', formatBytes(storageSize))}
                        </StorageUsageText>
                        {/* We can keep the detailed DataManagementModal separate and just link to it, 
                 or merge. For now, let's keep it separate to avoid breaking changes, 
                 and maybe render the DataManagementModal content here if we had time to refactor. 
                 But user asked for "Add dual theme selectors to Settings UI".
                 I will assume replacing the Data button with a Settings button that opens THIS modal, 
                 and THIS modal can open the Data Manager? 
                 Or just put the Appearance options INTO DataManagementModal? 
                 
                 Plan said: "Modify DataManagementModal (or create new AppearanceModal)".
                 Creating new Modal is safer.
              */}
                    </SettingRow>
                </Section>
            </ModalContent>
        </Modal>
    );
}
