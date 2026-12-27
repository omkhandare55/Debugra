const request = require('supertest');
const express = require('express');
const errorHandler = require('../middleware/errorHandler');
const aiRouter = require('../routes/ai');
const groqService = require('../services/groqService');
const memoryProfiler = require('../services/memoryProfiler');

jest.mock('../services/groqService', () => ({
  explainError: jest.fn(async () => ({ content: { issue: 'ok' }, usage: {} })),
  fixCodeAI: jest.fn(async () => ({ content: { fixedCode: 'ok' }, usage: {} })),
  explainLogicAI: jest.fn(async () => ({ content: { steps: [] }, usage: {} })),
  generateTestsAI: jest.fn(async () => ({ content: { testCases: [] }, usage: {} })),
  auditCodeAI: jest.fn(async () => ({ content: { findings: [] }, usage: {} })),
  visualizeAI: jest.fn(async () => ({ content: { steps: [] }, usage: {} })),
  explainCodeSnippetAI: jest.fn(async () => ({ content: { title: 'ok' }, usage: {} })),
  askFollowUpAI: jest.fn(async () => ({ content: { answer: 'ok' }, usage: {} })),
  analyzeComplexityAI: jest.fn(async (_code, _lang, _key, model) => ({
    content: { functionName: model || 'default' },
    usage: {},
  })),
}));

describe('errorHandler middleware', () => {
  const originalEnv = process.env.NODE_ENV;
  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it('strips Axios config/request objects and redacts 500 messages in production', async () => {
    process.env.NODE_ENV = 'production';
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const app = express();
    const leakedErr = Object.assign(new Error('secret upstream failure'), {
      config: { headers: { Authorization: 'Bearer secret' } },
      request: { socket: true },
      response: { config: { secret: true }, request: { raw: true } },
    });
    app.get('/boom', (_req, _res, next) => next(leakedErr));
    app.use(errorHandler);

    const res = await request(app).get('/boom');
    expect(res.status).toBe(500);
    expect(res.body.error).toBe('Internal server error');
    expect(res.body.stack).toBeUndefined();
    expect(leakedErr.config).toBeUndefined();
    expect(leakedErr.request).toBeUndefined();
    expect(leakedErr.response.config).toBeUndefined();
    expect(leakedErr.response.request).toBeUndefined();
    consoleSpy.mockRestore();
  });

  it('preserves 4xx error messages', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const app = express();
    const clientErr = Object.assign(new Error('Not allowed by CORS'), { status: 403 });
    app.get('/bad', (_req, _res, next) => next(clientErr));
    app.use(errorHandler);

    const res = await request(app).get('/bad');
    expect(res.status).toBe(403);
    expect(res.body.error).toBe('Not allowed by CORS');
    consoleSpy.mockRestore();
  });

  it('preserves explicitly exposed 502 messages in production', async () => {
    process.env.NODE_ENV = 'production';
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const app = express();
    const gatewayErr = Object.assign(
      new Error('Code execution services are temporarily unavailable. Please retry in a moment.'),
      { status: 502, expose: true }
    );
    app.get('/gateway', (_req, _res, next) => next(gatewayErr));
    app.use(errorHandler);

    const res = await request(app).get('/gateway');
    expect(res.status).toBe(502);
    expect(res.body.error).toBe(
      'Code execution services are temporarily unavailable. Please retry in a moment.'
    );
    consoleSpy.mockRestore();
  });
});

describe('/api/ai validation & model-aware caching', () => {
  let app;

  beforeEach(() => {
    jest.clearAllMocks();
    app = express();
    app.use(express.json());
    app.use('/api/ai', aiRouter);
  });

  it('rejects non-string payloads on /analyze-complexity via validateAiInput', async () => {
    const res = await request(app)
      .post('/api/ai/analyze-complexity')
      .send({ code: 12345, language: 'python' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/code must be a string/);
  });

  it('includes model in cache key and forwards model to analyzeComplexityAI', async () => {
    const res1 = await request(app)
      .post('/api/ai/analyze-complexity')
      .send({ code: 'x = 1', language: 'python', model: 'llama-3.1-8b-instant' });
    const res2 = await request(app)
      .post('/api/ai/analyze-complexity')
      .send({ code: 'x = 1', language: 'python', model: 'llama-3.3-70b-versatile' });
    const res3 = await request(app)
      .post('/api/ai/analyze-complexity')
      .send({ code: 'x = 1', language: 'python', model: 'llama-3.1-8b-instant' });

    expect(res1.status).toBe(200);
    expect(res2.status).toBe(200);
    expect(res3.status).toBe(200);
    expect(res1.body.content.functionName).toBe('llama-3.1-8b-instant');
    expect(res2.body.content.functionName).toBe('llama-3.3-70b-versatile');
    expect(res3.body.content.functionName).toBe('llama-3.1-8b-instant');
    expect(groqService.analyzeComplexityAI).toHaveBeenCalledTimes(2);
  });
});

describe('/api/rooms security guards', () => {
  afterEach(() => {
    jest.resetModules();
    jest.dontMock('../services/firebaseAdmin');
  });

  it('fails closed (503) on /api/rooms/create when Firebase Admin is explicitly unconfigured', async () => {
    jest.resetModules();
    jest.doMock('../services/firebaseAdmin', () => ({
      db: null,
      auth: null,
      isConfigured: false,
      getApp: () => null,
    }));
    const isolatedRoomsRouter = require('../routes/rooms');
    const app = express();
    app.use(express.json());
    app.use('/api/rooms', isolatedRoomsRouter);

    const res = await request(app)
      .post('/api/rooms/create')
      .send({ roomId: 'room123', createdBy: 'spoofed' });
    expect(res.status).toBe(503);
  });

  it('rejects unauthenticated requests (401) and oversized code (413) when Firebase Admin is configured', async () => {
    jest.resetModules();
    jest.doMock('../services/firebaseAdmin', () => ({
      db: { collection: jest.fn(() => ({ doc: jest.fn(() => ({ create: jest.fn() })) })) },
      auth: { verifyIdToken: jest.fn(async () => ({ uid: 'alice' })) },
      isConfigured: true,
      getApp: () => ({}),
    }));
    const isolatedRoomsRouter = require('../routes/rooms');
    const app = express();
    app.use(express.json({ limit: '1mb' }));
    app.use('/api/rooms', isolatedRoomsRouter);

    const unauthRes = await request(app)
      .post('/api/rooms/create')
      .send({ roomId: 'room123' });
    expect(unauthRes.status).toBe(401);

    const oversizedRes = await request(app)
      .post('/api/rooms/create')
      .set('Authorization', 'Bearer valid-token')
      .send({ roomId: 'room123', code: 'a'.repeat(500001) });
    expect(oversizedRes.status).toBe(413);
  });
});

describe('memoryProfiler leak detection', () => {
  it('ignores sub-0.5MB heap fluctuations', () => {
    memoryProfiler.clearWarnings();
    memoryProfiler.snapshots = [
      { heapUsed: 27.8, heapUsedPercent: 1 },
      { heapUsed: 27.85, heapUsedPercent: 1 },
    ];
    memoryProfiler.analyzeLeakPotential(memoryProfiler.snapshots[1]);
    expect(memoryProfiler.climbCounter).toBe(0);
    memoryProfiler.snapshots.push({ heapUsed: 28.4, heapUsedPercent: 1 });
    memoryProfiler.analyzeLeakPotential(memoryProfiler.snapshots[2]);
    expect(memoryProfiler.climbCounter).toBe(1);
    memoryProfiler.clearWarnings();
  });
});
