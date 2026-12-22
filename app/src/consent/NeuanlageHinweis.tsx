// Requirement „Hinweis auf Neuanlage beim ersten Start" (Capability
// `data-and-storage`): Stundenplan und Semesterticket der bisherigen App werden
// nicht übernommen. Der Vermerk entsteht nur beim allerersten Start
// (`ConsentGate`), bestehende Installationen sehen den Hinweis deshalb nie.
// „Alle lokalen Daten löschen" entfernt Vermerk und Einwilligung gemeinsam.

import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { useTranslation } from 'react-i18next';

import { logError } from '@/errors/AppError';
import { readJson, removeKey, writeJson } from '@/storage/kv';
import { ConfirmDialog } from '@/ui/ConfirmDialog';

const KEY = 'neuanlageHinweisOffen';

export async function merkeNeuanlageHinweis(): Promise<void> {
  // Die Weboberfläche hat keine Vorgänger-App.
  if (Platform.OS === 'web') return;
  try {
    await writeJson(KEY, true);
  } catch (error) {
    // Der Hinweis darf die Zustimmung nicht blockieren.
    logError('neuanlageHinweis.save', error);
  }
}

export function NeuanlageHinweis() {
  const { t } = useTranslation();
  const [offen, setOffen] = useState(false);

  useEffect(() => {
    readJson<boolean>(KEY, false)
      .then(setOffen)
      .catch((error) => logError('neuanlageHinweis.load', error));
  }, []);

  function abweisen() {
    setOffen(false);
    removeKey(KEY).catch((error) => logError('neuanlageHinweis.remove', error));
  }

  if (!offen) return null;

  return (
    <ConfirmDialog
      visible
      title={t('neuanlage.title')}
      message={t('neuanlage.body')}
      actions={[{ label: t('common.understood'), variant: 'primary', onPress: abweisen }]}
      onDismiss={abweisen}
    />
  );
}
