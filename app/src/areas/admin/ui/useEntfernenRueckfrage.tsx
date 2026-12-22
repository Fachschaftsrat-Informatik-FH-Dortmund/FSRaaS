import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmDialog } from '@/ui/ConfirmDialog';

/**
 * Rückfrage vor dem Entfernen eines Listeneintrags. Ohne Namen — eine neue,
 * noch leere Zeile — wird sofort entfernt.
 */
export function useEntfernenRueckfrage() {
  const { t } = useTranslation();
  const [offen, setOffen] = useState<{ name: string; entfernen: () => void } | null>(null);

  const frage = (name: string, entfernen: () => void) => {
    if (name) setOffen({ name, entfernen });
    else entfernen();
  };

  const dialog = (
    <ConfirmDialog
      visible={offen !== null}
      message={t('admin.removeConfirm', { name: offen?.name ?? '' })}
      actions={[
        {
          label: t('admin.remove'),
          variant: 'destructive',
          onPress: () => {
            offen?.entfernen();
            setOffen(null);
          },
        },
        { label: t('common.cancel'), onPress: () => setOffen(null) },
      ]}
      onDismiss={() => setOffen(null)}
    />
  );

  return { frage, dialog };
}
