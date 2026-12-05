import { useEffect, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { workspaceService } from '@/services/api';
import { useT } from '@/i18n';
import { EmptyState } from '@/components/EmptyState';
import { FolderGit2, Folder, FileCode2, ChevronRight, Loader2, Lock } from 'lucide-react';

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
                    <div className="overflow-auto border rounded-md bg-muted/30">
                      {loadingFile ? (
                        <div className="flex justify-center p-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
                      ) : file ? (
                        <div>
                          {file.truncated && <p className="text-xs text-muted-foreground p-2 border-b">{t('workspace.truncated')}</p>}
                          <pre className="text-xs p-3 whitespace-pre-wrap break-words font-mono">{file.content}</pre>
                        </div>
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
