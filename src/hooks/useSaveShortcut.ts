import { useEffect } from 'react';

/**
 * Registers a Cmd/Ctrl+Enter keyboard shortcut for form submission.
 * Used across TaskFormModal, QuestFormModal, SeasonWizardModal.
 */
export function useSaveShortcut(onSave: () => void, isOpen: boolean) {
    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                onSave();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onSave, isOpen]);
}
