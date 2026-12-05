import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { chatService, workspaceService } from '@/services/api';
import { useT } from '@/i18n';
import { EmptyState } from '@/components/EmptyState';
import { FolderGit2, Folder, FileCode2, ChevronRight, Loader2, Lock, Pencil, GitPullRequest, X, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface RepoSummary {
  id: number;
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  description: string | null;
  updatedAt: string;
  language: string | null;
}

interface BranchSummary {
  name: string;
  sha: string;
  protected: boolean;
}

interface ContentEntry {
  name: string;
  path: string;
  type: 'file' | 'dir';
  size: number;
  sha: string;
}

/** Naive LCS line diff: old/new lines prefixed with -/+/space. */
function diffLines(oldText: string, newText: string): string[] {
  const a = oldText.split('\n');
  const b = newText.split('\n');
  const m = a.length, n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: string[] = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) { out.push(' ' + a[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push('-' + a[i]); i++; }
    else { out.push('+' + b[j]); j++; }
  }
  while (i < m) out.push('-' + a[i++]);
  while (j < n) out.push('+' + b[j++]);
  return out;
}

export default function Workspace() {
  const t = useT();
  const [repos, setRepos] = useState<RepoSummary[] | null>(null);
  const [notLinked, setNotLinked] = useState(false);
  const [selectedRepo, setSelectedRepo] = useState<string>('');
  const [branches, setBranches] = useState<BranchSummary[]>([]);
  const [branch, setBranch] = useState<string>('');
  const [path, setPath] = useState<string>('');
  const [entries, setEntries] = useState<ContentEntry[]>([]);
  const [file, setFile] = useState<{ path: string; content: string; truncated: boolean } | null>(null);
  const [loadingTree, setLoadingTree] = useState(false);
  const [loadingFile, setLoadingFile] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [commitMessage, setCommitMessage] = useState('');
  const [workBranch, setWorkBranch] = useState('');
  const [saving, setSaving] = useState(false);
  const [prUrl, setPrUrl] = useState('');
  const [actionError, setActionError] = useState('');
  // AI proposal (G4): ask the assistant to propose an edit to the open file,
  // review the diff, then apply it through the normal edit -> branch -> PR flow.
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInstruction, setAiInstruction] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiProposal, setAiProposal] = useState<string | null>(null);

  useEffect(() => {
    workspaceService.listRepos()
      .then((r) => setRepos(r.data?.data?.repos ?? []))
      .catch((err) => {
        if (err?.response?.status === 404) setNotLinked(true);
        setRepos([]);
      });
  }, []);

  useEffect(() => {
    if (!selectedRepo) return;
    const [owner, repo] = selectedRepo.split('/');
    workspaceService.listBranches(owner, repo).then((r) => {
      const list = r.data?.data?.branches ?? [];
      setBranches(list);
      const def = repos?.find((x) => x.fullName === selectedRepo)?.defaultBranch;
      setBranch(list.find((b) => b.name === def)?.name || list[0]?.name || '');
    }).catch(() => setBranches([]));
    setPath('');
    setFile(null);
  }, [selectedRepo, repos]);

  useEffect(() => {
    setEditing(false);
    setDraft('');
    setPrUrl('');
    setActionError('');
  }, [selectedRepo, branch, path, file?.path]);

  useEffect(() => {
    if (!selectedRepo || !branch) return;
    const [owner, repo] = selectedRepo.split('/');
    setLoadingTree(true);
    workspaceService.listContents(owner, repo, path, branch)
      .then((r) => setEntries(r.data?.data?.entries ?? []))
      .catch(() => setEntries([]))
      .finally(() => setLoadingTree(false));
  }, [selectedRepo, branch, path]);

  const openEntry = (entry: ContentEntry) => {
    if (entry.type === 'dir') {
      setPath(entry.path);
      setFile(null);
      return;
    }
    const [owner, repo] = selectedRepo.split('/');
    setLoadingFile(true);
    workspaceService.readFile(owner, repo, entry.path, branch)
      .then((r) => setFile(r.data?.data?.file ?? null))
      .catch(() => setFile(null))
      .finally(() => setLoadingFile(false));
  };

  const proposeEdit = async () => {
    if (!file || !aiInstruction.trim()) return;
    setAiBusy(true);
    setActionError('');
    setAiProposal(null);
    try {
      const models = await chatService.getModels();
      const model = models.data?.data?.models?.[0]?.id;
      if (!model) throw new Error('no model');
      const prompt = [
        `You are editing the file "${file.path}" in a GitHub repository.`,
        `Apply this instruction: ${aiInstruction.trim()}`,
        'Return ONLY the full updated file content inside a single fenced code block, with no commentary.',
        '',
        'Current file content:',
        '```',
        file.content,
        '```'
      ].join('\n');
      const res = await chatService.generate(prompt, model);
      const text: string = res.data?.data?.message?.content ?? res.data?.data?.text ?? '';
      const fence = text.match(/```[a-zA-Z0-9]*\n([\s\S]*?)```/);
      const proposed = (fence ? fence[1] : text).replace(/\n$/, '');
      if (!proposed.trim()) throw new Error('empty proposal');
      setAiProposal(proposed);
    } catch {
      setActionError(t('workspace.proposalFailed'));
    } finally {
      setAiBusy(false);
    }
  };

  const startEdit = () => {
    if (!file) return;
    setDraft(file.content);
    setCommitMessage(`Update ${file.path}`);
    setEditing(true);
    setPrUrl('');
    setActionError('');
  };

  // Propose a change: commit onto a drs-ai/<slug> branch (created on demand),
  // then optionally open a PR back to the selected branch.
  const saveChange = async () => {
    if (!file || !selectedRepo || !commitMessage.trim()) return;
    const [owner, repo] = selectedRepo.split('/');
    setSaving(true);
    setActionError('');
    try {
      let target = workBranch;
      if (!target) {
        const base = file.path.split('/').pop() || 'file';
        const slug = base.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'edit';
        const res = await workspaceService.createBranch(owner, repo, `edit-${slug}`, branch);
        target = res.data?.data?.branch;
        setWorkBranch(target);
      }
      await workspaceService.upsertFile(owner, repo, {
        path: file.path,
        content: draft,
        message: commitMessage.trim(),
        branch: target
      });
      const refreshed = await workspaceService.readFile(owner, repo, file.path, target);
      setFile(refreshed.data?.data?.file ?? null);
      setBranch(target);
      setEditing(false);
    } catch {
      setActionError(t('workspace.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const openPr = async () => {
    if (!selectedRepo || !workBranch) return;
    const [owner, repo] = selectedRepo.split('/');
    const base = repos?.find((x) => x.fullName === selectedRepo)?.defaultBranch || 'main';
    setSaving(true);
    setActionError('');
    try {
      const res = await workspaceService.createPullRequest(owner, repo, {
        title: commitMessage.trim() || `Update ${file?.path}`,
        head: workBranch,
        base
      });
      const url = res.data?.data?.pullRequest?.url;
      if (url) setPrUrl(url);
    } catch {
      setActionError(t('workspace.prFailed'));
    } finally {
      setSaving(false);
    }
  };

  const crumbs = path ? path.split('/') : [];

  return (
    <div className="p-6 h-full flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <FolderGit2 className="w-6 h-6 text-primary" />
        <h1 className="text-2xl font-bold">{t('workspace.title')}</h1>
      </div>

      {notLinked ? (
        <EmptyState icon={FolderGit2} title={t('workspace.empty')} description={t('workspace.linkGithub')} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 flex-1 min-h-0">
          {/* Repo list */}
          <Card className="overflow-auto">
            <CardContent className="p-3 space-y-1">
              <p className="text-xs font-medium text-muted-foreground px-2 py-1">{t('workspace.repos')}</p>
              {repos === null ? (
                <div className="flex justify-center p-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
              ) : repos.length === 0 ? (
                <p className="text-sm text-muted-foreground p-2">{t('workspace.empty')}</p>
              ) : (
                repos.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => setSelectedRepo(r.fullName)}
                    className={`w-full text-start px-3 py-2 rounded-md text-sm hover:bg-accent flex items-center gap-2 ${selectedRepo === r.fullName ? 'bg-accent' : ''}`}
                  >
                    {r.private ? <Lock className="w-3.5 h-3.5 shrink-0 text-muted-foreground" /> : <FolderGit2 className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />}
                    <span className="truncate">{r.fullName}</span>
                  </button>
                ))
              )}
            </CardContent>
          </Card>

          {/* Tree + file viewer */}
          <Card className="md:col-span-2 overflow-hidden flex flex-col">
            <CardContent className="p-3 flex flex-col gap-3 min-h-0 flex-1">
              {!selectedRepo ? (
                <p className="text-sm text-muted-foreground p-2">{t('workspace.selectRepo')}</p>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <Select value={branch} onValueChange={setBranch}>
                      <SelectTrigger className="w-44">
                        <SelectValue placeholder={t('workspace.branches')} />
                      </SelectTrigger>
                      <SelectContent>
                        {branches.map((b) => (
                          <SelectItem key={b.name} value={b.name}>{b.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <nav className="text-sm text-muted-foreground flex items-center gap-1 overflow-auto">
                      <button className="hover:text-foreground" onClick={() => { setPath(''); setFile(null); }}>
                        {selectedRepo.split('/')[1]}
                      </button>
                      {crumbs.map((c, i) => (
                        <span key={i} className="flex items-center gap-1">
                          <ChevronRight className="w-3 h-3" />
                          <button className="hover:text-foreground" onClick={() => { setPath(crumbs.slice(0, i + 1).join('/')); setFile(null); }}>
                            {c}
                          </button>
                        </span>
                      ))}
                    </nav>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1 min-h-0">
                    <div className="overflow-auto border rounded-md">
                      {loadingTree ? (
                        <div className="flex justify-center p-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
                      ) : (
                        entries.map((e) => (
                          <button
                            key={e.path}
                            onClick={() => openEntry(e)}
                            className="w-full text-start px-3 py-1.5 text-sm hover:bg-accent flex items-center gap-2"
                          >
                            {e.type === 'dir' ? <Folder className="w-4 h-4 text-muted-foreground" /> : <FileCode2 className="w-4 h-4 text-muted-foreground" />}
                            <span className="truncate">{e.name}</span>
                          </button>
                        ))
                      )}
                    </div>
                    <div className="overflow-auto border rounded-md bg-muted/30 flex flex-col">
                      {loadingFile ? (
                        <div className="flex justify-center p-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
                      ) : file ? (
                        editing ? (
                          <div className="flex flex-col gap-2 p-2 h-full">
                            <textarea
                              className="flex-1 min-h-48 w-full rounded-md border bg-background p-2 text-xs font-mono resize-none"
                              value={draft}
                              onChange={(e) => setDraft(e.target.value)}
                            />
                            <Input
                              value={commitMessage}
                              onChange={(e) => setCommitMessage(e.target.value)}
                              placeholder={t('workspace.commitMessage')}
                              className="text-xs"
                            />
                            <div className="flex items-center gap-2">
                              <Button size="sm" onClick={saveChange} disabled={saving || !commitMessage.trim()}>
                                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : t('workspace.saveChange')}
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => setEditing(false)} disabled={saving}>
                                <X className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-col h-full">
                            <div className="flex items-center justify-between gap-2 p-2 border-b">
                              <span className="text-xs text-muted-foreground truncate">{file.path}{file.truncated ? ` (${t('workspace.truncated')})` : ''}</span>
                              <div className="flex items-center gap-1">
                                {workBranch && (
                                  <Button size="sm" variant="outline" className="h-7 text-xs" onClick={openPr} disabled={saving}>
                                    <GitPullRequest className="w-3.5 h-3.5 me-1" />{t('workspace.openPr')}
                                  </Button>
                                )}
                                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setAiOpen((v) => !v)} disabled={file.truncated}>
                                  <Sparkles className="w-3.5 h-3.5 me-1" />{t('workspace.askAi')}
                                </Button>
                                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={startEdit} disabled={file.truncated}>
                                  <Pencil className="w-3.5 h-3.5 me-1" />{t('workspace.edit')}
                                </Button>
                              </div>
                            </div>
                            {aiOpen && (
                              <div className="p-2 border-b space-y-2">
                                <div className="flex items-center gap-2">
                                  <Input
                                    value={aiInstruction}
                                    onChange={(e) => setAiInstruction(e.target.value)}
                                    placeholder={t('workspace.aiInstructionPlaceholder')}
                                    className="text-xs"
                                    onKeyDown={(e) => { if (e.key === 'Enter') proposeEdit(); }}
                                  />
                                  <Button size="sm" className="h-8 text-xs shrink-0" onClick={proposeEdit} disabled={aiBusy || !aiInstruction.trim()}>
                                    {aiBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : t('workspace.propose')}
                                  </Button>
                                </div>
                                {aiProposal !== null && (
                                  <div className="space-y-2">
                                    <div className="max-h-48 overflow-auto rounded border bg-background p-2 text-xs font-mono">
                                      {diffLines(file.content, aiProposal).map((line, i) => (
                                        <div key={i} className={line.startsWith('+') ? 'text-green-400' : line.startsWith('-') ? 'text-red-400 line-through opacity-70' : 'text-muted-foreground'}>
                                          {line || ' '}
                                        </div>
                                      ))}
                                    </div>
                                    <div className="flex items-center gap-2">
                                      <Button size="sm" className="h-7 text-xs" onClick={() => { setDraft(aiProposal); setEditing(true); setAiProposal(null); setAiOpen(false); }}>
                                        {t('workspace.applyProposal')}
                                      </Button>
                                      <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setAiProposal(null)}>
                                        {t('workspace.discardProposal')}
                                      </Button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                            {prUrl && (
                              <a href={prUrl} target="_blank" rel="noreferrer" className="text-xs text-primary underline p-2 border-b block truncate">
                                {prUrl}
                              </a>
                            )}
                            {actionError && <p className="text-xs text-destructive p-2 border-b">{actionError}</p>}
                            <pre className="text-xs p-3 whitespace-pre-wrap break-words font-mono overflow-auto flex-1">{file.content}</pre>
                          </div>
                        )
                      ) : (
                        <p className="text-sm text-muted-foreground p-3">{t('workspace.selectFile')}</p>
                      )}
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
