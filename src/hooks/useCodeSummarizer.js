import { useState, useCallback } from 'react';
import { getSessionApiKey } from '../services/secureApiKeyStore';

/**
 * useCodeSummarizer
 * Sends code to /api/ai/explain-logic and maps the structured response
 * into { summary, timeComplexity, spaceComplexity, steps }.
 */
export function useCodeSummarizer(apiUrl) {
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState(null); // { summary, timeComplexity, spaceComplexity, steps }
  const [error, setError] = useState(null);

  const summarize = useCallback(
    async (code, language) => {
      if (!code || !code.trim()) {
        setResult(null);
        setError('No code to summarize. Write something in the editor first.');
        setIsOpen(true);
        return;
      }

      setIsLoading(true);
      setIsOpen(true);
      setError(null);
      setResult(null);

      try {
        const headers = { 'Content-Type': 'application/json' };
        const sessionKey = getSessionApiKey();
        if (sessionKey) headers['X-Groq-Api-Key'] = sessionKey;

        const response = await fetch(`${apiUrl}/api/ai/explain-logic`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            code: code.slice(0, 3000),
            language,
          }),
        });

        if (!response.ok) throw new Error(`Server error: ${response.status}`);

        const data = await response.json();
        const content = data?.content || {};

        if (!content.summary) throw new Error('Invalid AI response structure');

        setResult({
          summary: content.summary || 'No summary available.',
          timeComplexity: content.timeComplexity || 'N/A',
          spaceComplexity: content.spaceComplexity || 'N/A',
          steps: Array.isArray(content.steps) ? content.steps : [],
        });
      } catch (err) {
        setError(err.message || 'Something went wrong. Please try again.');
      } finally {
        setIsLoading(false);
      }
    },
    [apiUrl]
  );

  const close = useCallback(() => {
    setIsOpen(false);
    setResult(null);
    setError(null);
  }, []);

  return { isOpen, isLoading, result, error, summarize, close };
}
