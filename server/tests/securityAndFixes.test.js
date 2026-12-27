const request = require('supertest');
const express = require('express');
const errorHandler = require('../middleware/errorHandler');
const aiRouter = require('../routes/ai');
const roomsRouter = require('../routes/rooms');
const groqService = require('../services/groqService');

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
  it('fails closed on /api/rooms/create when Firebase Admin is not configured', async () => {
    const app = express();
    app.use(express.json());
    app.use('/api/rooms', roomsRouter);

    const res = await request(app)
      .post('/api/rooms/create')
      .send({ roomId: 'room123', createdBy: 'spoofed' });
    expect(res.status).toBe(503);
  });
});
