import { useState } from 'react';
import { FolderOpen, Plus, MoreVertical, Code, Terminal } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toast } from 'sonner';
import { useT } from '@/i18n';
import { EmptyState } from '@/components/EmptyState';

interface Project {
  id: string;
  name: string;
  description: string;
  type: string;
  createdAt: Date;
}

export default function Projects() {
  const t = useT();
  const [projects, setProjects] = useState<Project[]>([]);
  const [newProject, setNewProject] = useState({ name: '', description: '', type: 'web' });

  const createProject = () => {
    if (!newProject.name) {
      toast.error(t('projects.nameRequired'));
      return;
    }

    const project: Project = {
      id: Date.now().toString(),
      name: newProject.name,
      description: newProject.description,
      type: newProject.type,
      createdAt: new Date()
    };

    setProjects([...projects, project]);
    setNewProject({ name: '', description: '', type: 'web' });
    toast.success(t('projects.created'));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold">{t('projects.title')}</h1>
          <p className="text-muted-foreground mt-2">
            {t('projects.subtitle')}
          </p>
        </div>

        <Dialog>
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-2" />
              {t('projects.new')}
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>{t('projects.createTitle')}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div>
                <label className="text-sm font-medium">{t('projects.nameLabel')}</label>
                <Input
                  value={newProject.name}
                  onChange={(e) => setNewProject({ ...newProject, name: e.target.value })}
                  placeholder={t('projects.namePlaceholder')}
                />
              </div>
              <div>
                <label className="text-sm font-medium">{t('projects.descLabel')}</label>
                <Textarea
                  value={newProject.description}
                  onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                  placeholder={t('projects.descPlaceholder')}
                />
              </div>
              <div>
                <label className="text-sm font-medium">{t('projects.typeLabel')}</label>
                <select
                  className="w-full p-2 rounded-md border bg-background"
                  value={newProject.type}
                  onChange={(e) => setNewProject({ ...newProject, type: e.target.value })}
                >
                  <option value="web">{t('projects.typeWeb')}</option>
                  <option value="api">{t('projects.typeApi')}</option>
                  <option value="cli">{t('projects.typeCli')}</option>
                  <option value="script">{t('projects.typeScript')}</option>
                </select>
              </div>
              <Button onClick={createProject} className="w-full">
                {t('projects.create')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {projects.length === 0 ? (
        <EmptyState icon={FolderOpen} title={t('projects.emptyTitle')} description={t('projects.emptySubtitle')} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((project) => (
            <Card key={project.id}>
              <CardHeader className="flex flex-row items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-pink-600 rounded-lg flex items-center justify-center">
                    {project.type === 'web' ? (
                      <Code className="w-5 h-5 text-white" />
                    ) : (
                      <Terminal className="w-5 h-5 text-white" />
                    )}
                  </div>
                  <div>
                    <CardTitle className="text-lg">{project.name}</CardTitle>
                    <p className="text-sm text-muted-foreground">
                      {project.type.toUpperCase()}
                    </p>
                  </div>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon">
                      <MoreVertical className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuItem>{t('projects.edit')}</DropdownMenuItem>
                    <DropdownMenuItem>{t('projects.export')}</DropdownMenuItem>
                    <DropdownMenuItem className="text-destructive">
                      {t('projects.delete')}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground line-clamp-2">
                  {project.description}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
