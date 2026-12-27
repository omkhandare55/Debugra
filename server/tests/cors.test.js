const request = require('supertest');
const { app, normalizeOrigin } = require('../server');

describe('CORS middleware', () => {
  it('allows preflight requests from an allowed development origin', async () => {
    const response = await request(app)
      .options('/api/execute')
      .set('Origin', 'http://localhost:5173');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('allows preflight requests from https://debugra.vercel.app', async () => {
    const response = await request(app)
      .options('/api/execute')
      .set('Origin', 'https://debugra.vercel.app');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-origin']).toBe('https://debugra.vercel.app');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('rejects requests without an Origin header', async () => {
    const response = await request(app).options('/api/execute');

    expect(response.status).toBe(403);
  });

  it('normalizes scheme-less origins and strips paths/trailing slashes', () => {
    expect(normalizeOrigin('debugra-preview.vercel.app')).toBe('https://debugra-preview.vercel.app');
    expect(normalizeOrigin('https://debugra.tech/')).toBe('https://debugra.tech');
    expect(normalizeOrigin('https://debugra.tech/editor?x=1')).toBe('https://debugra.tech');
    expect(normalizeOrigin('invalid origin!!')).toBe('');
  });
});
