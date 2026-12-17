import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { filterLegacyPresetFolders, LEGACY_PRESET_FOLDER_NAMES } from '../src/lib/folderCleanup';
import type { Chat, Folder } from '../src/types';

const ROOT = path.resolve(__dirname, '..');

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('UI cleanup & legacy preset folder removal (30 tests)', () => {
  // 1-21: Empty legacy preset folders across all 7 languages are stripped cleanly
  const workNames = Array.from(LEGACY_PRESET_FOLDER_NAMES.work);
  const studyNames = Array.from(LEGACY_PRESET_FOLDER_NAMES.study);
  const personalNames = Array.from(LEGACY_PRESET_FOLDER_NAMES.personal);

  it.each(workNames)('01-07: removes empty legacy work folder named "%s"', (name) => {
    const folders: Folder[] = [{ id: 'work', name, color: '#3b82f6', icon: 'work' }];
    expect(filterLegacyPresetFolders(folders, [])).toEqual([]);
  });

  it.each(studyNames)('08-14: removes empty legacy study folder named "%s"', (name) => {
    const folders: Folder[] = [{ id: 'study', name, color: '#10b981', icon: 'study' }];
    expect(filterLegacyPresetFolders(folders, [])).toEqual([]);
  });

  it.each(personalNames)('15-21: removes empty legacy personal folder named "%s"', (name) => {
    const folders: Folder[] = [{ id: 'personal', name, color: '#f59e0b', icon: 'personal' }];
    expect(filterLegacyPresetFolders(folders, [])).toEqual([]);
  });

  it('22: removes all 3 untouched Vietnamese preset folders together', () => {
    const folders: Folder[] = [
      { id: 'work', name: 'Công việc', color: '#3b82f6', icon: 'work' },
      { id: 'study', name: 'Học tập', color: '#10b981', icon: 'study' },
      { id: 'personal', name: 'Cá nhân', color: '#f59e0b', icon: 'personal' },
    ];
    expect(filterLegacyPresetFolders(folders, [])).toEqual([]);
  });

  it('23: strips preset folders with leading/trailing whitespace when empty', () => {
    const folders: Folder[] = [
      { id: 'work', name: '  Công việc  ', color: '#3b82f6' },
      { id: 'study', name: ' Study ', color: '#10b981' },
    ];
    expect(filterLegacyPresetFolders(folders, [])).toEqual([]);
  });

  it('24: preserves user-created custom folders alongside removed presets', () => {
    const folders: Folder[] = [
      { id: 'work', name: 'Công việc', color: '#3b82f6', icon: 'work' },
      { id: '1700000001', name: 'Robotics', color: '#123456' },
      { id: 'personal', name: 'Cá nhân', color: '#f59e0b', icon: 'personal' },
      { id: '1700000002', name: 'Firmware', color: '#654321' },
    ];
    expect(filterLegacyPresetFolders(folders, [])).toEqual([
      { id: '1700000001', name: 'Robotics', color: '#123456' },
      { id: '1700000002', name: 'Firmware', color: '#654321' },
    ]);
  });

  it('25: preserves a legacy preset id if the user renamed it to something custom', () => {
    const folders: Folder[] = [
      { id: 'work', name: 'PCB Designs', color: '#3b82f6', icon: 'work' },
      { id: 'study', name: 'Học tập', color: '#10b981', icon: 'study' },
    ];
    expect(filterLegacyPresetFolders(folders, [])).toEqual([
      { id: 'work', name: 'PCB Designs', color: '#3b82f6', icon: 'work' },
    ]);
  });

  it('26: preserves a legacy preset folder if it already holds at least one chat', () => {
    const folders: Folder[] = [
      { id: 'work', name: 'Công việc', color: '#3b82f6', icon: 'work' },
      { id: 'study', name: 'Học tập', color: '#10b981', icon: 'study' },
      { id: 'personal', name: 'Cá nhân', color: '#f59e0b', icon: 'personal' },
    ];
    const chats: Array<Pick<Chat, 'folderId'>> = [{ folderId: 'study' }, { folderId: undefined }];
    expect(filterLegacyPresetFolders(folders, chats)).toEqual([
      { id: 'study', name: 'Học tập', color: '#10b981', icon: 'study' },
    ]);
  });

  it('27: safely handles corrupted or non-array localStorage folder payloads', () => {
    expect(filterLegacyPresetFolders(null)).toEqual([]);
    expect(filterLegacyPresetFolders(undefined)).toEqual([]);
    expect(filterLegacyPresetFolders({ bad: true })).toEqual([]);
    expect(filterLegacyPresetFolders([null, 42, 'bad', { id: 'valid', name: 'Keep' }])).toEqual([
      { id: 'valid', name: 'Keep' },
    ]);
  });

  it('28: removes LiveClock pill and Calendar header clock from App.tsx', () => {
    const appSource = readWorkspaceFile('src/App.tsx');
    expect(appSource).not.toMatch(/\bLiveClock\b/);
    expect(appSource).not.toMatch(/\bCalendar\b/);
  });

  it('29: removes Đồ thị (Graph Lab) header button and modal from App.tsx while keeping inline charts', () => {
    const appSource = readWorkspaceFile('src/App.tsx');
    const markdownSource = readWorkspaceFile('src/components/MarkdownRenderer.tsx');
    expect(appSource).not.toMatch(/\bisGraphLabOpen\b/);
    expect(appSource).not.toMatch(/\bdefaultGraphLabConfig\b/);
    expect(appSource).not.toMatch(/\bBarChart3\b/);
    expect(appSource).not.toMatch(/uiExtras\.header\.graphs/);
    expect(markdownSource).toMatch(/\bUniversalChartRenderer\b/);
  });

  it('30: removes default preset folders initializer and hides empty uncategorized divider in Sidebar', () => {
    const appSource = readWorkspaceFile('src/App.tsx');
    const sidebarSource = readWorkspaceFile('src/components/Sidebar.tsx');
    expect(appSource).not.toMatch(/uiExtras\.header\.defaultWork/);
    expect(appSource).not.toMatch(/uiExtras\.header\.defaultStudy/);
    expect(appSource).not.toMatch(/uiExtras\.header\.defaultPersonal/);
    expect(appSource).toMatch(/filterLegacyPresetFolders/);
    expect(sidebarSource).toMatch(/localizedFolders\.length\s*>\s*0/);
  });
});
