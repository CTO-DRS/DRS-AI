import { Router, type Request, type RequestHandler, type Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { verifyToken } from '../middleware/auth';
import { createRateLimiter } from '../middleware/rateLimiter';
import logger from '../utils/logger';

const router = Router();

interface ServiceConfig {
  path: string;
  target: string;
  changeOrigin: boolean;
  pathRewrite: { [key: string]: string };
  requiresAuth: boolean;
  rateLimit?: {
    windowMs: number;
    max: number;
  };
  ws?: boolean;
}

const services: ServiceConfig[] = [
  {
    path: '/api/v1/auth',
    target: process.env.AUTH_SERVICE_URL || 'http://localhost:3001',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/auth': '' },
    requiresAuth: false,
    rateLimit: {
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 10 // 10 attempts
    }
  },
  {
    path: '/api/v1/models',
    target: process.env.ROUTER_SERVICE_URL || 'http://localhost:3002',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/models': '/models' },
    requiresAuth: true,
    rateLimit: {
      windowMs: 60 * 1000,
      max: 50
    }
  },
  {
    path: '/api/v1/chat',
    target: process.env.ROUTER_SERVICE_URL || 'http://localhost:3002',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/chat': '/chat' },
    requiresAuth: true,
    ws: true
  },
  {
    path: '/api/v1/agents',
    target: process.env.ORCHESTRATOR_URL || 'http://localhost:3003',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/agents': '/agents' },
    requiresAuth: true
  },
  // ===== Agent Teams (multi-agent orchestration) =====
  {
    path: '/api/v1/teams',
    target: process.env.ORCHESTRATOR_URL || 'http://localhost:3003',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/teams': '/teams' },
    requiresAuth: true
  },
  // ===== Tool registry / function calling =====
  {
    path: '/api/v1/agent-tools',
    target: process.env.ORCHESTRATOR_URL || 'http://localhost:3003',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/agent-tools': '/tools' },
    requiresAuth: true
  },
  {
    path: '/api/v1/tasks',
    target: process.env.ORCHESTRATOR_URL || 'http://localhost:3003',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/tasks': '/tasks' },
    requiresAuth: true
  },
  {
    path: '/api/v1/teams',
    target: process.env.ORCHESTRATOR_URL || 'http://localhost:3003',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/teams': '/teams' },
    requiresAuth: true
  },
  {
    path: '/api/v1/plans',
    target: process.env.ORCHESTRATOR_URL || 'http://localhost:3003',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/plans': '/plans' },
    requiresAuth: true
  },
  {
    path: '/api/v1/approvals',
    target: process.env.ORCHESTRATOR_URL || 'http://localhost:3003',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/approvals': '/approvals' },
    requiresAuth: true
  },
  {
    path: '/api/v1/mcp',
    target: process.env.ORCHESTRATOR_URL || 'http://localhost:3003',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/mcp': '/mcp' },
    requiresAuth: true
  },
  {
    // Agent knowledge memory (orchestrator /memory) — distinct from the
    // legacy conversation memory microservice at /api/v1/memory.
    path: '/api/v1/knowledge',
    target: process.env.ORCHESTRATOR_URL || 'http://localhost:3003',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/knowledge': '/memory' },
    requiresAuth: true
  },
  {
    // Built-in agent tools (web search, status) from the orchestrator.
    path: '/api/v1/tools',
    target: process.env.ORCHESTRATOR_URL || 'http://localhost:3003',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/tools': '/tools' },
    requiresAuth: true
  },
  {
    // A2A (Agent-to-Agent) protocol: remote peer registry + messaging.
    path: '/api/v1/a2a',
    target: process.env.ORCHESTRATOR_URL || 'http://localhost:3003',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/a2a': '/a2a' },
    requiresAuth: true
  },
  {
    path: '/api/v1/skills',
    target: process.env.SKILLS_SERVICE_URL || 'http://localhost:3044',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/skills': '' },
    requiresAuth: true
  },
  {
    // Alias used by skill share links (SKILLS_PUBLIC_PATH default)
    path: '/api/skills',
    target: process.env.SKILLS_SERVICE_URL || 'http://localhost:3044',
    changeOrigin: true,
    pathRewrite: { '^/api/skills': '' },
    requiresAuth: false,
    rateLimit: {
      windowMs: 60 * 1000,
      max: 60
    }
  },
  {
    path: '/api/v1/memory',
    target: process.env.MEMORY_SERVICE_URL || 'http://localhost:3004',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/memory': '' },
    requiresAuth: true
  },
  {
    path: '/api/v1/files',
    target: process.env.FILES_SERVICE_URL || 'http://localhost:3005',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/files': '' },
    requiresAuth: true
  },
  {
    path: '/api/v1/voice',
    target: process.env.VOICE_SERVICE_URL || 'http://localhost:3006',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/voice': '' },
    requiresAuth: true
  },
  {
    path: '/api/v1/admin',
    target: process.env.ADMIN_SERVICE_URL || 'http://localhost:3007',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/admin': '' },
    requiresAuth: true,
    rateLimit: {
      windowMs: 60 * 1000,
      max: 200
    }
  },
  // ===== OpenAI-compatible surface (OpenAI SDKs: baseURL http://<host>:3000/api/openai/v1) =====
  {
    path: '/api/openai',
    target: process.env.ROUTER_SERVICE_URL || 'http://localhost:3002',
    changeOrigin: true,
    pathRewrite: { '^/api/openai': '' },
    requiresAuth: true
  },
  // ===== Hybrid RAG (retrieval, indexing) =====
  {
    path: '/api/v1/rag',
    target: process.env.HYBRID_RAG_URL || 'http://localhost:3022',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/rag': '/api/v1/rag' },
    requiresAuth: true
  },
  // ===== Workflow engine =====
  {
    path: '/api/v1/workflows',
    target: process.env.WORKFLOW_ENGINE_URL || 'http://localhost:3011',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/workflows': '' },
    requiresAuth: true
  },
  // ===== Auto builder (app generation) =====
  {
    path: '/api/v1/builder',
    target: process.env.AUTO_BUILDER_URL || 'http://localhost:3018',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/builder': '/api/builder' },
    requiresAuth: true
  },
  // ===== Code interpreter =====
  {
    path: '/api/v1/interpreter',
    target: process.env.CODE_INTERPRETER_URL || 'http://localhost:3014',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/interpreter': '' },
    requiresAuth: true
  },
  // ===== Multi-model ensemble =====
  {
    path: '/api/v1/multi-model',
    target: process.env.MULTI_MODEL_URL || 'http://localhost:3017',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/multi-model': '/api/models' },
    requiresAuth: true
  },
  // ===== Advanced memory =====
  {
    path: '/api/v1/advanced-memory',
    target: process.env.ADVANCED_MEMORY_URL || 'http://localhost:3016',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/advanced-memory': '/api/memory' },
    requiresAuth: true
  },
  // ===== LLM guardrail =====
  {
    path: '/api/v1/guardrail',
    target: process.env.LLM_GUARDRAIL_URL || 'http://localhost:3021',
    changeOrigin: true,
    pathRewrite: { '^/api/v1/guardrail': '/api/v1/guardrail' },
    requiresAuth: true
  }
];

services.forEach((service) => {
  const middlewares: RequestHandler[] = [];

  if (service.rateLimit) {
    middlewares.push(createRateLimiter(service.rateLimit));
  }

  if (service.requiresAuth) {
    middlewares.push(verifyToken);
  }

  const proxyMiddleware = createProxyMiddleware({
    target: service.target,
    changeOrigin: service.changeOrigin,
    pathRewrite: service.pathRewrite,
    ws: service.ws || false,
    on: {
      error: (err, _req, res) => {
        logger.error(`Proxy error for ${service.path}:`, err);
        const response = res as unknown as Response;
        if (!response.headersSent) {
          response.status(503).json({
            success: false,
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'Service temporarily unavailable'
            }
          });
        }
      },
      proxyReq: (proxyReq, rawReq, _res) => {
      const req = rawReq as unknown as Request;
      if (req.context?.requestId) {
        proxyReq.setHeader('X-Request-ID', req.context.requestId);
      }
      // SECURITY: identity headers are NEVER trusted from the client. Strip any
      // client-supplied identity headers first, then re-set them only from the
      // token-verified identity (req.user is populated by verifyToken / API-key
      // validation). This prevents X-User-ID spoofing on both authenticated and
      // public routes.
      (['X-User-ID', 'X-User-Role', 'X-User-Email', 'X-User-Username'] as const).forEach((h) => {
        proxyReq.removeHeader(h);
      });
      if (req.user) {
        // Skip undefined claims: setHeader(undefined) throws inside the proxy
        // event handler, which escapes Express and kills the whole process.
        if (req.user.id !== undefined) proxyReq.setHeader('X-User-ID', req.user.id);
        if (req.user.role !== undefined) proxyReq.setHeader('X-User-Role', req.user.role);
      }
      // Global express.json()/urlencoded() parsers consume the request stream
      // before the proxy runs. Without re-writing the buffered body, proxied
      // POST/PUT/PATCH requests carry a Content-Length but no body — targets
      // wait forever and the client hangs. Re-send the parsed JSON payload.
      const contentType = req.headers['content-type'] || '';
      if (
        req.body &&
        contentType.includes('application/json') &&
        ['POST', 'PUT', 'PATCH', 'DELETE'].includes((req.method || '').toUpperCase())
      ) {
        const bodyData = JSON.stringify(req.body);
        proxyReq.setHeader('Content-Type', 'application/json');
        proxyReq.setHeader('Content-Length', Buffer.byteLength(bodyData));
        proxyReq.write(bodyData);
      }
      logger.debug(`Proxying request to ${service.target}${req.path}`);
    },
      proxyRes: (proxyRes, _req, _res) => {
        proxyRes.headers['X-Gateway'] = 'DRS-VIP-AI';
      }
    }
  });

  middlewares.push(proxyMiddleware);

  router.use(service.path, ...middlewares);
  logger.info(`Registered proxy route: ${service.path} -> ${service.target}`);
});

export default router;
