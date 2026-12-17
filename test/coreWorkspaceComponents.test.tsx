// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('motion/react', () => {
  const stripMotionProps = (props: Record<string, any>) => {
    const {
      initial,
      animate,
      exit,
      transition,
      whileHover,
      whileTap,
      layout,
      layoutId,
      variants,
      ...rest
    } = props;
    void initial;
    void animate;
    void exit;
    void transition;
    void whileHover;
    void whileTap;
    void layout;
    void layoutId;
    void variants;
    return rest;
  };
  return {
    AnimatePresence: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
    motion: {
      div: ({ children, ...props }: any) => <div {...stripMotionProps(props)}>{children}</div>,
      aside: ({ children, ...props }: any) => <aside {...stripMotionProps(props)}>{children}</aside>,
    },
  };
});

vi.mock('../src/components/MarkdownRenderer', () => ({
  DirectoryTreeBlock: ({ treeText, title }: { treeText: string; title?: string }) => (
    <div data-testid="mock-directory-tree">
      <div data-testid="mock-tree-title">{title}</div>
      <pre data-testid="mock-tree-text">{treeText}</pre>
    </div>
  ),
  getPyodideRuntime: vi.fn(async () => ({
    runPythonAsync: vi.fn(async () => ''),
    setStdout: vi.fn(),
    setStderr: vi.fn(),
  })),
}));

import { FileOperationBox } from '../src/components/FileOperationBox';
import WorkspaceRunnerModal from '../src/components/WorkspaceRunnerModal';
import FolderTreeModal from '../src/components/FolderTreeModal';
import { SpreadsheetTableBlock } from '../src/components/SpreadsheetTableBlock';
import Sidebar from '../src/components/Sidebar';
import { FolderItem, SortableChatItem } from '../src/components/SidebarItems';
import { FlowchartView } from '../src/components/FlowchartView';
import { FileBrandIcon } from '../src/components/FileBrandIcon';
import { UI_TRANSLATIONS } from '../src/constants';
import { getUiExtras } from '../src/lib/i18nExtended';
import { AIMode, Chat, FileOperationRecord, Folder, KnowledgeNode, Language, Theme, WorkspaceFile } from '../src/types';
import type { SavedWorkspaceFolder } from '../src/lib/folderVault';

const enT = UI_TRANSLATIONS[Language.ENGLISH];
const enExtras = getUiExtras(Language.ENGLISH);

const makeFile = (filePath: string, content: string, extra: Partial<WorkspaceFile> = {}): WorkspaceFile => ({
  path: filePath,
  name: filePath.split('/').pop() || filePath,
  mimeType: 'text/plain',
  size: content.length,
  content,
  isBinary: false,
  ...extra,
});

let clipboardWriteMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  clipboardWriteMock = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: clipboardWriteMock },
    configurable: true,
    writable: true,
  });
  window.HTMLElement.prototype.scrollIntoView = vi.fn();
  if (!globalThis.URL.createObjectURL) {
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-url');
  }
  if (!globalThis.URL.revokeObjectURL) {
    globalThis.URL.revokeObjectURL = vi.fn();
  }
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('FileOperationBox', () => {
  it('01: returns null when operations list is empty', () => {
    const { container } = render(
      <FileOperationBox operations={[]} theme={Theme.DARK} language={Language.ENGLISH} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('02: renders running status and line delta counts for done operations', () => {
    const ops: FileOperationRecord[] = [
      { path: 'src/streaming.ts', action: 'create', status: 'running' },
      {
        path: 'src/utils.ts',
        action: 'edit',
        status: 'done',
        oldContent: 'export const a = 1;\n',
        newContent: 'export const a = 2;\nexport const b = 3;\n',
      },
      { path: 'src/old.ts', action: 'delete', status: 'done', oldContent: 'x\ny', removedLines: 2 },
    ];

    render(<FileOperationBox operations={ops} theme={Theme.DARK} language={Language.ENGLISH} />);

    expect(screen.getByText('src/streaming.ts')).toBeInTheDocument();
    expect(screen.getByText(`· ${enExtras.fileOps.creating}`)).toBeInTheDocument();
    expect(screen.getByText(`· ${enExtras.fileOps.edited}`)).toBeInTheDocument();
    expect(screen.getByText('+2')).toBeInTheDocument();
    expect(screen.getByText('-1')).toBeInTheDocument();
    expect(screen.getByText(`· ${enExtras.fileOps.deleted}`)).toBeInTheDocument();
    expect(screen.getByText('-2')).toBeInTheDocument();
  });

  it('03: expands inspectable edit operation and switches between diff and full code tabs', async () => {
    const user = userEvent.setup();
    const ops: FileOperationRecord[] = [
      {
        path: 'src/math.ts',
        action: 'edit',
        status: 'done',
        oldContent: 'export const add = (a: number, b: number) => a + b;',
        newContent: 'export const add = (a: number, b: number) => a + b;\nexport const mul = (a: number, b: number) => a * b;',
      },
    ];

    render(<FileOperationBox operations={ops} theme={Theme.LIGHT} language={Language.ENGLISH} />);
    const toggleBtn = screen.getByRole('button', { name: /src\/math\.ts/i });
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggleBtn);
    expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(enExtras.fileOps.editedHunks)).toBeInTheDocument();
    expect(screen.getByText(/export const mul/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: enExtras.fileOps.fullCode }));
    expect(screen.getByText(/export const add = \(a: number, b: number\) => a \+ b;/)).toBeInTheDocument();
  });

  it('04: resolves created file content from fallbackCodeByPath when newContent is omitted', async () => {
    const user = userEvent.setup();
    const ops: FileOperationRecord[] = [{ path: 'src/Fallback.ts', action: 'create', status: 'done' }];

    render(
      <FileOperationBox
        operations={ops}
        theme={Theme.DARK}
        language={Language.ENGLISH}
        fallbackCodeByPath={{ 'src/fallback.ts': 'export const fallbackReady = true;' }}
      />
    );

    await user.click(screen.getByRole('button', { name: /src\/Fallback\.ts/i }));
    expect(screen.getByText('export const fallbackReady = true;')).toBeInTheDocument();
  });

  it('05: calls onRevertOperation when Undo is clicked and renders reverted state cleanly', async () => {
    const user = userEvent.setup();
    const onRevert = vi.fn();
    const op: FileOperationRecord = {
      path: 'src/Button.tsx',
      action: 'edit',
      status: 'done',
      oldContent: 'old code',
      newContent: 'new code',
    };

    const { rerender } = render(
      <FileOperationBox
        operations={[op]}
        theme={Theme.DARK}
        language={Language.ENGLISH}
        onRevertOperation={onRevert}
      />
    );

    await user.click(screen.getByRole('button', { name: /src\/Button\.tsx/i }));
    await user.click(screen.getByRole('button', { name: enExtras.fileOps.undo }));
    expect(onRevert).toHaveBeenCalledWith(op);

    rerender(
      <FileOperationBox
        operations={[{ ...op, reverted: true }]}
        theme={Theme.DARK}
        language={Language.ENGLISH}
        onRevertOperation={onRevert}
      />
    );

    expect(screen.getByText(`· ${enExtras.fileOps.reverted}`)).toBeInTheDocument();
    expect(screen.getByText('src/Button.tsx')).toHaveClass('line-through');
    expect(screen.queryByRole('button', { name: enExtras.fileOps.undo })).not.toBeInTheDocument();
  });

  it('06: copies file contents via navigator.clipboard and shows Copied feedback', async () => {
    const ops: FileOperationRecord[] = [
      { path: 'src/index.ts', action: 'create', status: 'done', newContent: 'console.log("hello");' },
    ];

    render(<FileOperationBox operations={ops} theme={Theme.DARK} language={Language.ENGLISH} />);
    fireEvent.click(screen.getByRole('button', { name: /src\/index\.ts/i }));
    fireEvent.click(screen.getByRole('button', { name: enExtras.common.copy }));

    expect(clipboardWriteMock).toHaveBeenCalledWith('console.log("hello");');
    expect(await screen.findByText(enExtras.common.copied)).toBeInTheDocument();
  });

  it('07: calls onSelectFile when Open file is clicked and hides it for deleted files', async () => {
    const user = userEvent.setup();
    const onSelectFile = vi.fn();
    const ops: FileOperationRecord[] = [
      { path: 'src/App.tsx', action: 'create', status: 'done', newContent: 'export default 1;' },
      { path: 'src/Legacy.tsx', action: 'delete', status: 'done', oldContent: 'export default 0;' },
    ];

    render(
      <FileOperationBox
        operations={ops}
        theme={Theme.DARK}
        language={Language.ENGLISH}
        onSelectFile={onSelectFile}
      />
    );

    await user.click(screen.getByRole('button', { name: /src\/App\.tsx/i }));
    await user.click(screen.getByRole('button', { name: enExtras.fileOps.openFile }));
    expect(onSelectFile).toHaveBeenCalledWith('src/App.tsx');

    await user.click(screen.getByRole('button', { name: /src\/Legacy\.tsx/i }));
    expect(screen.queryByRole('button', { name: enExtras.fileOps.openFile })).not.toBeInTheDocument();
  });
});

describe('WorkspaceRunnerModal', () => {
  const sampleFiles: WorkspaceFile[] = [
    makeFile('index.html', '<!doctype html><html><body><div id="root"></div></body></html>'),
    makeFile('src/App.tsx', 'import React from "react";\nexport default function App() { return <div>Hi</div>; }'),
    makeFile('src/utils/calc.ts', 'export const sum = (a: number, b: number) => a + b;'),
    makeFile('asset/logo.png', '', {
      mimeType: 'image/png',
      dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      isBinary: true,
      size: 16,
    }),
  ];

  const baseProps = {
    isOpen: true,
    theme: Theme.DARK,
    language: Language.ENGLISH,
    t: enT,
    workspaceName: 'demo-app',
    files: sampleFiles,
    onClose: vi.fn(),
    onLoadFolderFiles: vi.fn(),
    onAddAssets: vi.fn(),
    onUpdateFile: vi.fn(),
    onDeleteFile: vi.fn(),
    onClearWorkspace: vi.fn(),
  };

  it('08: renders nothing when isOpen is false', () => {
    const { container } = render(<WorkspaceRunnerModal {...baseProps} isOpen={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('09: displays workspace name, tab counts, and switches between Run, Files, Assets, and Vault tabs', async () => {
    const user = userEvent.setup();
    render(<WorkspaceRunnerModal {...baseProps} />);

    expect(screen.getByText('demo-app')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: new RegExp(`${enT.workspaceFilesTab} \\(4\\)`) })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: new RegExp(`${enT.workspaceAssetsTab} \\(1\\)`) })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: new RegExp(`${enT.workspaceFilesTab} \\(4\\)`) }));
    expect(screen.getByText('src/')).toBeInTheDocument();
    expect(screen.getByText('App.tsx')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: new RegExp(`${enT.workspaceAssetsTab} \\(1\\)`) }));
    expect(screen.getByText('asset/logo.png')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: new RegExp(`${enExtras.workspace.vaultTab}`) }));
    expect(screen.getByText(enExtras.workspace.vaultLocal)).toBeInTheDocument();
  });

  it('10: expands/collapses directory nodes and filters files via search input in Files tab', async () => {
    const user = userEvent.setup();
    render(<WorkspaceRunnerModal {...baseProps} />);

    await user.click(screen.getByRole('button', { name: new RegExp(`${enT.workspaceFilesTab} \\(4\\)`) }));
    expect(screen.getByText('calc.ts')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'src/' }));
    expect(screen.queryByText('calc.ts')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'src/' }));
    expect(screen.getByText('calc.ts')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(enExtras.workspace.searchFilesPh.replace('{count}', '4'));
    const treePanel = searchInput.closest('.border-r') as HTMLElement;
    await user.type(searchInput, 'calc');
    expect(within(treePanel).getByText('calc.ts')).toBeInTheDocument();
    expect(within(treePanel).queryByText('index.html')).not.toBeInTheDocument();

    const clearBtn = searchInput.parentElement?.querySelector('button');
    expect(clearBtn).toBeTruthy();
    await user.click(clearBtn!);
    expect(within(treePanel).getByText('index.html')).toBeInTheDocument();
  });

  it('11: selects a file in Files tab and fires onUpdateFile when editing source code', async () => {
    const user = userEvent.setup();
    const onUpdateFile = vi.fn();
    render(<WorkspaceRunnerModal {...baseProps} onUpdateFile={onUpdateFile} />);

    await user.click(screen.getByRole('button', { name: new RegExp(enT.workspaceFilesTab) }));
    await user.click(screen.getByText('calc.ts'));

    const editor = screen.getByDisplayValue('export const sum = (a: number, b: number) => a + b;');
    fireEvent.change(editor, { target: { value: 'export const sum = (a: number, b: number) => a + b + 1;' } });
    expect(onUpdateFile).toHaveBeenCalledWith(
      'src/utils/calc.ts',
      'export const sum = (a: number, b: number) => a + b + 1;'
    );
  });

  it('12: creates a new file through the inline Add File input in Files tab', async () => {
    const user = userEvent.setup();
    const onUpdateFile = vi.fn();
    render(<WorkspaceRunnerModal {...baseProps} onUpdateFile={onUpdateFile} />);

    await user.click(screen.getByRole('button', { name: new RegExp(enT.workspaceFilesTab) }));
    const addToggleButtons = screen.getAllByTitle(enExtras.workspace.addFile);
    await user.click(addToggleButtons[addToggleButtons.length - 1]);

    const pathInput = screen.getByPlaceholderText('src/App.tsx, popup.js...');
    await user.type(pathInput, '/src/hooks/useCounter.ts');
    await user.click(screen.getByRole('button', { name: 'Add' }));

    expect(onUpdateFile).toHaveBeenCalledWith('src/hooks/useCounter.ts', '');
  });

  it('13: deletes an individual file via its tree row trash button', async () => {
    const user = userEvent.setup();
    const onDeleteFile = vi.fn();
    render(<WorkspaceRunnerModal {...baseProps} onDeleteFile={onDeleteFile} />);

    await user.click(screen.getByRole('button', { name: new RegExp(enT.workspaceFilesTab) }));
    const row = screen.getByText('calc.ts').closest('.group') as HTMLElement;
    const buttons = row.querySelectorAll('button');
    const trashBtn = buttons[buttons.length - 1];
    await user.click(trashBtn);

    expect(onDeleteFile).toHaveBeenCalledWith('src/utils/calc.ts');
  });

  it('14: copies asset reference path and deletes asset in Assets tab', async () => {
    const onDeleteFile = vi.fn();
    render(<WorkspaceRunnerModal {...baseProps} onDeleteFile={onDeleteFile} />);

    fireEvent.click(screen.getByRole('button', { name: new RegExp(`${enT.workspaceAssetsTab} \\(1\\)`) }));
    expect(screen.getByAltText('logo.png')).toHaveAttribute('src', 'data:image/png;base64,iVBORw0KGgo=');

    fireEvent.click(screen.getByRole('button', { name: enT.assetCopyPath }));
    expect(clipboardWriteMock).toHaveBeenCalledWith('asset/logo.png');
    expect(await screen.findByText(enT.assetCopiedPath)).toBeInTheDocument();

    const assetCard = screen.getByText('asset/logo.png').parentElement!;
    const cardButtons = assetCard.querySelectorAll('button');
    fireEvent.click(cardButtons[cardButtons.length - 1]);
    expect(onDeleteFile).toHaveBeenCalledWith('asset/logo.png');
  });

  it('15: manages Vault folders (create, rename, open & run, delete)', async () => {
    const user = userEvent.setup();
    const onCreateVaultFolder = vi.fn();
    const onRenameVaultFolder = vi.fn();
    const onDeleteVaultFolder = vi.fn();
    const onSelectVaultFolder = vi.fn();
    const vaultFolders: SavedWorkspaceFolder[] = [
      {
        id: 'vf-1',
        accountKey: 'dev@example.com',
        name: 'my-starter',
        files: [makeFile('main.py', 'print(1)')],
        languages: ['Python'],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
    ];

    render(
      <WorkspaceRunnerModal
        {...baseProps}
        user={{ email: 'dev@example.com' }}
        vaultFolders={vaultFolders}
        activeVaultFolderId="vf-1"
        onCreateVaultFolder={onCreateVaultFolder}
        onRenameVaultFolder={onRenameVaultFolder}
        onDeleteVaultFolder={onDeleteVaultFolder}
        onSelectVaultFolder={onSelectVaultFolder}
      />
    );

    await user.click(screen.getByRole('button', { name: new RegExp(enExtras.workspace.vaultTab) }));
    expect(screen.getByText(/dev@example\.com/)).toBeInTheDocument();
    expect(screen.getByText('my-starter')).toBeInTheDocument();

    const folderInput = screen.getByPlaceholderText(enExtras.workspace.createFolder);
    await user.type(folderInput, 'ai-lab');
    await user.click(screen.getByRole('button', { name: enExtras.workspace.createFolder }));
    expect(onCreateVaultFolder).toHaveBeenCalledWith('ai-lab');

    await user.click(screen.getByTitle(enT.renameFolderPrompt));
    const renameInput = screen.getByDisplayValue('my-starter');
    await user.clear(renameInput);
    await user.type(renameInput, 'renamed-starter');
    await user.click(screen.getByRole('button', { name: enExtras.workspace.save }));
    expect(onRenameVaultFolder).toHaveBeenCalledWith('vf-1', 'renamed-starter');

    await user.click(screen.getByRole('button', { name: enExtras.workspace.openAndRun }));
    expect(onSelectVaultFolder).toHaveBeenCalledWith(vaultFolders[0]);

    // Navigate back to vault tab to trigger delete
    await user.click(screen.getByRole('button', { name: new RegExp(enExtras.workspace.vaultTab) }));
    await user.click(screen.getByTitle(enExtras.common.cancel));
    expect(onDeleteVaultFolder).toHaveBeenCalledWith('vf-1');
  });

  it('16: triggers onSaveToDisk confirmation badge and onClearWorkspace button', async () => {
    const user = userEvent.setup();
    const onSaveToDisk = vi.fn().mockResolvedValue(true);
    const onClearWorkspace = vi.fn();

    render(
      <WorkspaceRunnerModal
        {...baseProps}
        onSaveToDisk={onSaveToDisk}
        onClearWorkspace={onClearWorkspace}
      />
    );

    await user.click(screen.getByTitle(enT.workspaceSaveDisk));
    await waitFor(() => expect(onSaveToDisk).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(enT.workspaceSavedDisk)).toBeInTheDocument();

    await user.click(screen.getByTitle(enT.workspaceClear));
    expect(onClearWorkspace).toHaveBeenCalledTimes(1);
  });

  it('17: applies a template from Templates menu and exits fullscreen on Escape key', async () => {
    const user = userEvent.setup();
    const onLoadFolderFiles = vi.fn();
    render(<WorkspaceRunnerModal {...baseProps} onLoadFolderFiles={onLoadFolderFiles} />);

    await user.click(screen.getByRole('button', { name: 'Templates' }));
    const firstTemplateBtn = screen.getByText('React + TS + Motion UI').closest('button')!;
    await user.click(firstTemplateBtn);
    expect(onLoadFolderFiles).toHaveBeenCalledTimes(1);

    const fsBtn = screen.getAllByRole('button', { name: enExtras.workspace.fullscreen })[0];
    await user.click(fsBtn);
    expect(screen.getAllByRole('button', { name: enExtras.workspace.minimize }).length).toBeGreaterThanOrEqual(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getAllByRole('button', { name: enExtras.workspace.fullscreen }).length).toBeGreaterThanOrEqual(1);
  });
});

describe('FolderTreeModal', () => {
  const baseProps = {
    isOpen: true,
    theme: Theme.DARK,
    t: enT,
    onClose: vi.fn(),
    onInsertToChat: vi.fn(),
    onSendToAi: vi.fn(),
  };

  it('18: renders nothing when isOpen is false', () => {
    const { container } = render(<FolderTreeModal {...baseProps} isOpen={false} />);
    expect(container.firstChild).toBeNull();
  });

  it('19: dynamically updates ASCII folder tree preview and restores Sample paths', async () => {
    const user = userEvent.setup();
    render(<FolderTreeModal {...baseProps} />);

    const rootInput = screen.getByPlaceholderText(enT.customTreeRootPh);
    const pathsInput = screen.getByPlaceholderText(/Enter one path per line/i);

    await user.clear(rootInput);
    await user.type(rootInput, 'core-pkg');
    await user.clear(pathsInput);
    await user.type(pathsInput, 'src/index.ts\ntest/index.test.ts');

    await waitFor(() => {
      expect(screen.getByTestId('mock-tree-title')).toHaveTextContent('core-pkg');
      expect(screen.getByTestId('mock-tree-text')).toHaveTextContent('core-pkg/');
      expect(screen.getByTestId('mock-tree-text')).toHaveTextContent('index.test.ts');
    });

    await user.click(screen.getByRole('button', { name: /Sample/i }));
    await waitFor(() => {
      expect(screen.getByTestId('mock-tree-text')).toHaveTextContent('Sidebar.tsx');
    });
  });

  it('20: invokes onInsertToChat and onClose when Insert to Chat is clicked', async () => {
    const user = userEvent.setup();
    const onInsertToChat = vi.fn();
    const onClose = vi.fn();
    render(<FolderTreeModal {...baseProps} onInsertToChat={onInsertToChat} onClose={onClose} />);

    await waitFor(() => expect(screen.getByTestId('mock-tree-text')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: enT.customTreeInsertChat }));

    expect(onInsertToChat).toHaveBeenCalledTimes(1);
    expect(onInsertToChat.mock.calls[0][1]).toBe('my-project');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('21: invokes onSendToAi and onClose when Send to AI is clicked, and supports Cancel', async () => {
    const user = userEvent.setup();
    const onSendToAi = vi.fn();
    const onClose = vi.fn();
    render(<FolderTreeModal {...baseProps} onSendToAi={onSendToAi} onClose={onClose} />);

    await waitFor(() => expect(screen.getByTestId('mock-tree-text')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: enT.customTreeSendAi }));
    expect(onSendToAi).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: enT.cancel }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('SpreadsheetTableBlock', () => {
  const sampleSheet = JSON.stringify({
    title: 'Sprint Budget',
    columns: ['Item', 'Cost'],
    rows: [
      ['Cloud', '100'],
      ['Domain', '20'],
      ['Total', '=SUM(B1:B2)'],
    ],
  });

  it('22: renders spreadsheet title, grid size badge, and evaluated formula cell', () => {
    render(<SpreadsheetTableBlock rawInput={sampleSheet} theme="dark" language={Language.ENGLISH} />);

    expect(screen.getByDisplayValue('Sprint Budget')).toBeInTheDocument();
    expect(screen.getByText('3×2')).toBeInTheDocument();
    expect(screen.getByText('120')).toBeInTheDocument();
  });

  it('23: edits selected cell via formula bar fx and recomputes dependent SUM cell live', () => {
    render(<SpreadsheetTableBlock rawInput={sampleSheet} theme="light" language={Language.ENGLISH} />);

    fireEvent.click(screen.getByText('100'));
    const fxInput = screen.getByPlaceholderText(enExtras.sheet.cellPh);
    fireEvent.change(fxInput, { target: { value: '250' } });

    expect(screen.getByText('270')).toBeInTheDocument();
  });

  it('24: adds and deletes rows and columns cleanly while enforcing minimum 1x1 size', async () => {
    const user = userEvent.setup();
    render(<SpreadsheetTableBlock rawInput={sampleSheet} theme="dark" language={Language.ENGLISH} />);

    await user.click(screen.getByTitle(enExtras.sheet.addRow));
    expect(screen.getByText('4×2')).toBeInTheDocument();

    await user.click(screen.getByTitle(enExtras.sheet.addCol));
    expect(screen.getByText('4×3')).toBeInTheDocument();

    await user.click(screen.getByTitle(enExtras.common.close));
    expect(screen.getByText('3×3')).toBeInTheDocument();

    await user.click(screen.getByTitle(enExtras.sheet.removeCol));
    expect(screen.getByText('3×2')).toBeInTheDocument();
  });

  it('25: inserts a quick =SUM(...) formula row and supports filtering with empty-state message', async () => {
    const user = userEvent.setup();
    render(<SpreadsheetTableBlock rawInput={sampleSheet} theme="dark" language={Language.ENGLISH} />);

    fireEvent.click(screen.getByText('100'));
    await user.click(screen.getByTitle('SUM'));
    expect(screen.getByText('4×2')).toBeInTheDocument();

    const filterInput = screen.getByPlaceholderText(enExtras.sheet.filterPh);
    await user.type(filterInput, 'Domain');
    expect(screen.getByText('Domain')).toBeInTheDocument();
    expect(screen.queryByText('Cloud')).not.toBeInTheDocument();

    await user.clear(filterInput);
    await user.type(filterInput, 'nonexistent_row');
    expect(screen.getByText(new RegExp(enExtras.sheet.noMatchingRows))).toBeInTheDocument();
  });

  it('26: sorts column values, copies Markdown table, and inserts spreadsheet block via onInsertMarkdown', async () => {
    const onInsertMarkdown = vi.fn();
    render(
      <SpreadsheetTableBlock
        rawInput={sampleSheet}
        theme="dark"
        language={Language.ENGLISH}
        onInsertMarkdown={onInsertMarkdown}
      />
    );

    const sortBtn = document.querySelector('th button[title="Cost"]') as HTMLButtonElement;
    expect(sortBtn).toBeTruthy();
    fireEvent.click(sortBtn);
    const tableRows = Array.from(document.querySelectorAll('tbody tr')).map((r) => r.textContent || '');
    expect(tableRows[0]).toContain('Domain');

    fireEvent.click(screen.getByRole('button', { name: 'MD' }));
    expect(clipboardWriteMock).toHaveBeenCalled();
    expect(clipboardWriteMock.mock.calls[0][0]).toContain('| Item | Cost |');

    fireEvent.click(screen.getByRole('button', { name: enExtras.sheet.insertChat }));
    expect(onInsertMarkdown).toHaveBeenCalledTimes(1);
    expect(onInsertMarkdown.mock.calls[0][0]).toContain('```spreadsheet');
  });
});

describe('Sidebar & SidebarItems', () => {
  const sampleFolders: Folder[] = [
    { id: 'work', name: 'Work', color: '#3b82f6', icon: 'work' },
    { id: 'custom-1', name: 'Robotics', color: '#10b981' },
  ];

  const sampleChats: Chat[] = [
    {
      id: 'c1',
      title: 'Workspace Architecture',
      folderId: 'work',
      mode: AIMode.CHAT,
      language: Language.ENGLISH,
      lastTimestamp: 1000,
      messages: [],
    },
    {
      id: 'c2',
      title: 'Loose Draft',
      mode: AIMode.CHAT,
      language: Language.ENGLISH,
      lastTimestamp: 900,
      messages: [],
    },
  ];

  const makeSidebarProps = (overrides: Record<string, any> = {}) => ({
    user: { username: 'tester', role: 'user' },
    isOpen: true,
    chats: sampleChats,
    folders: sampleFolders,
    activeChatId: 'c1',
    deletingChatId: null,
    binaryTitle: '010101',
    theme: Theme.DARK,
    t: enT,
    language: Language.ENGLISH,
    chatSearch: '',
    chatSearchMode: 'All' as AIMode | 'All',
    onNewChat: vi.fn(),
    onSelectChat: vi.fn(),
    onRenameChat: vi.fn(),
    onDeleteChat: vi.fn(),
    onRenameFolder: vi.fn(),
    onDeleteFolder: vi.fn(),
    onCreateFolder: vi.fn(),
    onChatSearchChange: vi.fn(),
    onChatSearchModeChange: vi.fn(),
    onLogout: vi.fn(),
    onSync: vi.fn(),
    onClearHistory: vi.fn(),
    onDragEnd: vi.fn(),
    onDragStart: vi.fn(),
    filteredChats: sampleChats,
    ...overrides,
  });

  it('27: renders folders with chat counts and uncategorized chats section', () => {
    render(<Sidebar {...makeSidebarProps()} />);

    expect(screen.getByText(enT.defaultFolderWork)).toBeInTheDocument();
    expect(screen.getByText('(1)')).toBeInTheDocument();
    expect(screen.getByText('Robotics')).toBeInTheDocument();
    expect(screen.getByText('(0)')).toBeInTheDocument();
    expect(screen.getByText(enT.uncategorized)).toBeInTheDocument();
    expect(screen.getByText('Workspace Architecture')).toBeInTheDocument();
    expect(screen.getByText('Loose Draft')).toBeInTheDocument();
  });

  it('28: FolderItem toggles child list collapse and invokes rename/delete without toggling collapse', async () => {
    const user = userEvent.setup();
    const onRename = vi.fn();
    const onDelete = vi.fn();

    render(
      <FolderItem
        folder={{ id: 'f1', name: 'Firmware', color: '#f59e0b', icon: 'study' }}
        isOver={false}
        onRename={onRename}
        onDelete={onDelete}
        chats={[sampleChats[0]]}
        activeChatId={null}
        deletingChatId={null}
        binaryTitle="101010"
        theme={Theme.DARK}
        onSelectChat={vi.fn()}
        onRenameChat={vi.fn()}
        onDeleteChat={vi.fn()}
      />
    );

    expect(screen.getByText('Workspace Architecture')).toBeInTheDocument();
    const headerRow = screen.getByText('Firmware').closest('div')!.parentElement!;
    const actionBtns = headerRow.querySelectorAll('button');
    await user.click(actionBtns[0]);
    expect(onRename).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Workspace Architecture')).toBeInTheDocument();

    await user.click(actionBtns[1]);
    expect(onDelete).toHaveBeenCalledWith('f1');

    await user.click(screen.getByText('Firmware'));
    expect(screen.queryByText('Workspace Architecture')).not.toBeInTheDocument();
  });

  it('29: SortableChatItem renders binaryTitle during deletion and triggers select, rename, and delete', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onRename = vi.fn();
    const onDelete = vi.fn();

    const { rerender } = render(
      <SortableChatItem
        chat={sampleChats[0]}
        activeChatId="c1"
        deletingChatId={null}
        binaryTitle="010110"
        theme={Theme.MATRIX}
        onSelect={onSelect}
        onRename={onRename}
        onDelete={onDelete}
      />
    );

    await user.click(screen.getByText('Workspace Architecture'));
    expect(onSelect).toHaveBeenCalledWith('c1');

    const row = screen.getByText('Workspace Architecture').closest('.group\\/chat')!;
    const rowBtns = row.querySelectorAll('button');
    await user.click(rowBtns[0]);
    expect(onRename).toHaveBeenCalledTimes(1);
    await user.click(rowBtns[1]);
    expect(onDelete).toHaveBeenCalledTimes(1);

    rerender(
      <SortableChatItem
        chat={sampleChats[0]}
        activeChatId="c1"
        deletingChatId="c1"
        binaryTitle="010110"
        theme={Theme.MATRIX}
        onSelect={onSelect}
        onRename={onRename}
        onDelete={onDelete}
      />
    );
    expect(screen.getByText('010110')).toBeInTheDocument();
  });

  it('30: Sidebar wires New Chat, Search input, Create Folder prompt, and Clear History', async () => {
    const user = userEvent.setup();
    const onNewChat = vi.fn();
    const onChatSearchChange = vi.fn();
    const onCreateFolder = vi.fn();
    const onClearHistory = vi.fn();
    vi.spyOn(window, 'prompt').mockReturnValue('New Agents');

    render(
      <Sidebar
        {...makeSidebarProps({
          onNewChat,
          onChatSearchChange,
          onCreateFolder,
          onClearHistory,
        })}
      />
    );

    const newChatBtn = screen.getByRole('button', { name: enT.newChat });
    expect(newChatBtn.className).not.toContain('bg-blue-600');
    expect(newChatBtn.className).toContain('bg-zinc-800');
    await user.click(newChatBtn);
    expect(onNewChat).toHaveBeenCalledTimes(1);

    const searchInput = screen.getByPlaceholderText(enT.searchPlaceholder);
    await user.type(searchInput, 'Arch');
    expect(onChatSearchChange).toHaveBeenCalled();

    await user.click(screen.getByTitle(enT.newFolderPrompt));
    expect(onCreateFolder).toHaveBeenCalledWith('New Agents');

    await user.click(screen.getByRole('button', { name: enT.clearAll }));
    expect(onClearHistory).toHaveBeenCalledTimes(1);
  });

  it('31: Sidebar renders admin Knowledge tab and filters knowledge nodes by query', async () => {
    const user = userEvent.setup();
    const nodes: KnowledgeNode[] = [
      {
        id: 'k1',
        category: 'Architecture',
        difficulty: 'medium',
        confidence: 0.95,
        tags: ['vite', 'react'],
        content: 'Vite workspace bundler rule',
        timestamp: 1,
      },
      {
        id: 'k2',
        category: 'Medical',
        difficulty: 'hard',
        confidence: 0.9,
        tags: ['fhir'],
        content: 'Drug interaction cross-check',
        timestamp: 2,
      },
    ];

    render(
      <Sidebar
        {...makeSidebarProps({
          user: { username: 'admin', role: 'admin' },
          nodes,
          onDeleteNode: vi.fn(),
        })}
      />
    );

    await user.click(screen.getByRole('button', { name: enT.knowledgeTab }));
    expect(screen.getByText('Vite workspace bundler rule')).toBeInTheDocument();
    expect(screen.getByText('Drug interaction cross-check')).toBeInTheDocument();

    await user.type(screen.getByPlaceholderText('Search memory category/content...'), 'fhir');
    expect(screen.queryByText('Vite workspace bundler rule')).not.toBeInTheDocument();
    expect(screen.getByText('Drug interaction cross-check')).toBeInTheDocument();
  });
});

describe('FlowchartView & FileBrandIcon', () => {
  const samplePayload = {
    type: 'flowchart' as const,
    title: 'Auth Flow',
    flowchart: {
      nodes: [
        { id: 'n1', label: 'Start Request', kind: 'start', description: 'Receive client payload.' },
        { id: 'n2', label: 'Valid Token?', kind: 'decision', description: 'Verify JWT signature.' },
        { id: 'n3', label: 'Return 200 OK', kind: 'end', description: 'Send JSON response.' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3', label: 'Yes' },
      ],
    },
  };

  it('32: renders flowchart nodes and updates Inspector panel when a node block is clicked', () => {
    const onSelectInfo = vi.fn();
    render(
      <FlowchartView
        payload={samplePayload as any}
        isDark={true}
        isFullscreen={false}
        language={Language.ENGLISH}
        onSelectInfo={onSelectInfo}
      />
    );

    expect(screen.getByText('Receive client payload.')).toBeInTheDocument();
    const decisionGroup = document.querySelector('[data-node-id="n2"]')!;
    fireEvent.click(decisionGroup);

    expect(screen.getByText('Verify JWT signature.')).toBeInTheDocument();
    expect(onSelectInfo).toHaveBeenCalledWith(expect.stringContaining('Valid Token?'));
  });

  it('33: steps through walkthrough nodes via Next and Previous toolbar controls', async () => {
    const user = userEvent.setup();
    render(
      <FlowchartView
        payload={samplePayload as any}
        isDark={false}
        isFullscreen={false}
        language={Language.ENGLISH}
      />
    );

    expect(screen.getByText('Step 1/3')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: enExtras.flowchart.next }));
    expect(screen.getByText('Step 2/3')).toBeInTheDocument();
    expect(screen.getByText('Verify JWT signature.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: enExtras.flowchart.prev }));
    expect(screen.getByText('Step 1/3')).toBeInTheDocument();
    expect(screen.getByText('Receive client payload.')).toBeInTheDocument();
  });

  it('34: zooms in/out/resets and pans SVG canvas safely across pointerDown -> pointerMove -> pointerUp/Cancel', async () => {
    const user = userEvent.setup();
    render(
      <FlowchartView
        payload={samplePayload as any}
        isDark={true}
        isFullscreen={false}
        language={Language.ENGLISH}
      />
    );

    const transformGroup = document.querySelector('g[transform]')!;
    const svg = transformGroup.closest('svg')!;
    const viewport = svg.parentElement!;

    await user.click(screen.getByRole('button', { name: enExtras.charts.zoomIn }));
    expect(transformGroup.getAttribute('transform')).toContain('scale(1.15)');

    await user.click(screen.getByRole('button', { name: enExtras.charts.resetZoom }));
    expect(transformGroup.getAttribute('transform')).toContain('scale(1)');

    fireEvent.pointerDown(viewport, { clientX: 100, clientY: 100, target: viewport });
    fireEvent.pointerMove(viewport, { clientX: 145, clientY: 130 });
    fireEvent.pointerUp(viewport);
    fireEvent.pointerMove(viewport, { clientX: 180, clientY: 160 });
    fireEvent.pointerCancel(viewport);

    expect(transformGroup.getAttribute('transform')).toContain('translate(');
  });

  it('35: renders binary-search default fallback graph when payload is empty', () => {
    render(
      <FlowchartView
        payload={{ type: 'flowchart', title: 'Default' } as any}
        isDark={true}
        isFullscreen={false}
        language={Language.ENGLISH}
      />
    );
    expect(screen.getByText('Step 1/7')).toBeInTheDocument();
  });

  it('36: FileBrandIcon renders accessible SVG icons for pptx, docx, pdf, zip, and code', () => {
    const { rerender } = render(<FileBrandIcon type="pptx" size={32} />);
    expect(screen.getByLabelText('PowerPoint')).toHaveAttribute('width', '32');

    rerender(<FileBrandIcon type="docx" />);
    expect(screen.getByLabelText('Word Document')).toBeInTheDocument();

    rerender(<FileBrandIcon type="pdf" />);
    expect(screen.getByLabelText('PDF Document')).toBeInTheDocument();

    rerender(<FileBrandIcon type="zip" />);
    expect(screen.getByLabelText('ZIP Archive')).toBeInTheDocument();

    rerender(<FileBrandIcon type="code" />);
    expect(screen.getByLabelText('File')).toBeInTheDocument();
  });
});
