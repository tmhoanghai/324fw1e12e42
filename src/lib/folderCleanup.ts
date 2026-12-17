import type { Chat, Folder } from '../types';

export const LEGACY_PRESET_FOLDER_NAMES: Record<string, ReadonlySet<string>> = {
  work: new Set(['Công việc', 'Work', 'Trabajo', 'Travail', 'Arbeit', '工作', '仕事']),
  study: new Set(['Học tập', 'Study', 'Estudio', 'Études', 'Lernen', '学习', '学習']),
  personal: new Set(['Cá nhân', 'Personal', 'Privé', 'Personnel', 'Privat', '个人', '個人']),
};

/**
 * Removes untouched legacy preset folders (work / study / personal) that have no
 * assigned chats so both fresh sessions and migrated localStorage sessions stay minimal.
 * Any user-created folder or folder containing chats is preserved.
 */
export function filterLegacyPresetFolders(
  rawFolders: unknown,
  chats: ReadonlyArray<Pick<Chat, 'folderId'>> = []
): Folder[] {
  if (!Array.isArray(rawFolders)) return [];

  const occupiedFolderIds = new Set<string>();
  for (const chat of chats) {
    if (chat && typeof chat.folderId === 'string' && chat.folderId.trim()) {
      occupiedFolderIds.add(chat.folderId);
    }
  }

  return rawFolders.filter((entry): entry is Folder => {
    if (!entry || typeof entry !== 'object') return false;
    const candidate = entry as Partial<Folder>;
    if (typeof candidate.id !== 'string' || typeof candidate.name !== 'string') return false;

    const presetNames = LEGACY_PRESET_FOLDER_NAMES[candidate.id];
    if (!presetNames) return true;

    const trimmedName = candidate.name.trim();
    const isUntouchedPresetName = presetNames.has(trimmedName);
    const hasChats = occupiedFolderIds.has(candidate.id);

    return !isUntouchedPresetName || hasChats;
  });
}
