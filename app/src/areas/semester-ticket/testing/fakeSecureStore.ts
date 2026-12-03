// Testersatz für `expo-secure-store` mit Zustand, damit Schlüssel über mehrere
// Aufrufe erhalten bleiben (der globale Ersatz in jest.setup.js ist zustandslos).

export const __eintraege = new Map<string, string>();

export const WHEN_UNLOCKED = 'whenUnlocked';
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 'whenUnlockedThisDeviceOnly';

export const getItemAsync = jest.fn(async (k: string) => __eintraege.get(k) ?? null);
export const setItemAsync = jest.fn(async (k: string, v: string) => {
  __eintraege.set(k, v);
});
export const deleteItemAsync = jest.fn(async (k: string) => {
  __eintraege.delete(k);
});
