import { Router, Response } from 'express';
import githubWorkspace, { GithubWorkspaceError } from '../services/githubWorkspaceService';
import { authenticate, AuthedRequest } from '../middleware/authenticate';
import logger from '../utils/logger';

// GitHub workspace (read): repos, branches, directory listings, file contents.
// All routes need a DRS session; the user's GitHub token stays server side.
const router = Router();
router.use(authenticate);

const fail = (res: Response, error: unknown) => {
  const known = error instanceof GithubWorkspaceError;
  if (!known) logger.error('GitHub workspace error:', error);
  const status = known ? (error as GithubWorkspaceError).status : 500;
  res.status(status).json({
    success: false,
    error: {
      code: known ? (error as GithubWorkspaceError).code : 'INTERNAL_ERROR',
      message: known ? (error as Error).message : 'Internal error'
    }
  });
};

router.get('/workspace/repos', async (req: AuthedRequest, res: Response) => {
  try {
    const repos = await githubWorkspace.listRepos(req.userId!);
    res.json({ success: true, data: { repos } });
  } catch (error) {
    fail(res, error);
  }
});

router.get('/workspace/repos/:owner/:repo/branches', async (req: AuthedRequest, res: Response) => {
  try {
    const branches = await githubWorkspace.listBranches(req.userId!, req.params.owner, req.params.repo);
    res.json({ success: true, data: { branches } });
  } catch (error) {
    fail(res, error);
  }
});

router.get('/workspace/repos/:owner/:repo/contents', async (req: AuthedRequest, res: Response) => {
  try {
    const path = String(req.query.path || '');
    const ref = req.query.ref ? String(req.query.ref) : undefined;
    if (req.query.type === 'file' || (path && !req.query.type && String(req.query.file || '') === '1')) {
      const file = await githubWorkspace.readFile(req.userId!, req.params.owner, req.params.repo, path, ref);
      return res.json({ success: true, data: { file } });
    }
    const entries = await githubWorkspace.listPath(req.userId!, req.params.owner, req.params.repo, path, ref);
    res.json({ success: true, data: { entries } });
  } catch (error) {
    fail(res, error);
  }
});

router.post('/workspace/repos/:owner/:repo/branches', async (req: AuthedRequest, res: Response) => {
  try {
    const { slug, fromBranch } = req.body || {};
    if (!slug || typeof slug !== 'string') {
      return res.status(400).json({ success: false, error: { code: 'BAD_SLUG', message: 'slug is required' } });
    }
    const result = await githubWorkspace.createWorkspaceBranch(
      req.userId!,
      req.params.owner,
      req.params.repo,
      slug,
      typeof fromBranch === 'string' && fromBranch ? fromBranch : undefined
    );
    res.status(result.created ? 201 : 200).json({ success: true, data: result });
  } catch (error) {
    fail(res, error);
  }
});

router.put('/workspace/repos/:owner/:repo/contents', async (req: AuthedRequest, res: Response) => {
  try {
    const { path, content, message, branch } = req.body || {};
    if (!path || typeof content !== 'string' || !message || !branch) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'path, content, message and branch are required' }
      });
    }
    const result = await githubWorkspace.upsertFile(
      req.userId!,
      req.params.owner,
      req.params.repo,
      branch,
      path,
      content,
      message
    );
    res.json({ success: true, data: result });
  } catch (error) {
    fail(res, error);
  }
});

router.post('/workspace/repos/:owner/:repo/pulls', async (req: AuthedRequest, res: Response) => {
  try {
    const { title, body, head, base } = req.body || {};
    if (!title || !head || !base) {
      return res.status(400).json({
        success: false,
        error: { code: 'BAD_REQUEST', message: 'title, head and base are required' }
      });
    }
    const pr = await githubWorkspace.createPullRequest(
      req.userId!,
      req.params.owner,
      req.params.repo,
      head,
      base,
      title,
      typeof body === 'string' ? body : undefined
    );
    res.status(201).json({ success: true, data: { pullRequest: pr } });
  } catch (error) {
    fail(res, error);
  }
});

export default router;
