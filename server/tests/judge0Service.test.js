jest.mock('axios');
const axios = require('axios');
const { executeCode } = require('../services/judge0Service');

describe('judge0Service fallbacks', () => {
  let warnSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('falls back from Judge0 502 and Wandbox 403 to Godbolt Compiler Explorer', async () => {
    axios.post
      .mockRejectedValueOnce(Object.assign(new Error('Request failed with status code 502'), { status: 502 }))
      .mockRejectedValueOnce(Object.assign(new Error('Request failed with status code 403'), { status: 403 }))
      .mockResolvedValueOnce({
        data: {
          code: 0,
          didExecute: true,
          execTime: 87,
          stdout: [{ text: '42' }],
          stderr: [],
          buildResult: { code: 0, stderr: [] },
        },
      });

    const result = await executeCode('print(42)', 71, '');

    expect(axios.post).toHaveBeenCalledTimes(3);
    expect(axios.post.mock.calls[1][0]).toBe('https://wandbox.org/api/compile.json');
    expect(axios.post.mock.calls[1][2].headers['User-Agent']).toBe('Debugra-Server/1.0');
    expect(axios.post.mock.calls[2][0]).toBe('https://godbolt.org/api/compiler/python313/compile');
    expect(result).toEqual({
      stdout: '42',
      stderr: null,
      compile_output: null,
      status: { id: 3, description: 'Accepted' },
      time: '0.087',
      memory: null,
    });
  });

  it('maps Godbolt compilation failures and strips ANSI codes', async () => {
    axios.post
      .mockRejectedValueOnce(new Error('Judge0 down'))
      .mockRejectedValueOnce(new Error('Wandbox blocked'))
      .mockResolvedValueOnce({
        data: {
          code: -1,
          didExecute: false,
          stdout: [],
          stderr: [{ text: 'Build failed' }],
          buildResult: {
            code: 1,
            stderr: [{ text: '\x1b[01m\x1b[Kerror: undeclared identifier\x1b[m\x1b[K' }],
          },
        },
      });

    const result = await executeCode('int main(){ return x; }', 54, '');

    expect(result.status).toEqual({ id: 6, description: 'Compilation Error' });
    expect(result.compile_output).toBe('error: undeclared identifier');
    expect(result.stderr).toBe('error: undeclared identifier');
  });

  it('falls back to Godbolt on Wandbox OCI runtime error', async () => {
    axios.post
      .mockRejectedValueOnce(new Error('Judge0 down'))
      .mockResolvedValueOnce({ data: { status: '126', compiler_error: 'OCI runtime error' } })
      .mockResolvedValueOnce({
        data: {
          code: 0,
          didExecute: true,
          stdout: [{ text: 'recovered' }],
          stderr: [],
          buildResult: { code: 0, stderr: [] },
        },
      });

    const result = await executeCode('print("recovered")', 71, '');
    expect(result.status).toEqual({ id: 3, description: 'Accepted' });
    expect(result.stdout).toBe('recovered');
  });

  it('wraps upstream 403/502 outages as exposed 502 instead of leaking HTTP 403', async () => {
    axios.post
      .mockRejectedValueOnce(Object.assign(new Error('502 Bad Gateway'), { status: 502 }))
      .mockRejectedValueOnce(Object.assign(new Error('Request failed with status code 403'), { status: 403 }))
      .mockRejectedValueOnce(Object.assign(new Error('Godbolt timeout'), { status: 504 }));

    await expect(executeCode('print(1)', 71, '')).rejects.toMatchObject({
      status: 502,
      expose: true,
      message: 'Code execution services are temporarily unavailable. Please retry in a moment.',
    });
  });
});
