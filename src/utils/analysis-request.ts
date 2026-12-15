const TRANSIENT_HTTP_STATUSES = new Set([502, 503, 504]);
const RETRY_DELAY_MS = 750;

export async function fetchAnalysisWithRetry(url: string, body: FormData): Promise<Response> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(url, {
        method: 'POST',
        body,
      });
    } catch (error) {
      if (attempt === 0 && error instanceof TypeError && /fetch/i.test(error.message)) {
        console.warn('Analysis API network request failed; retrying once');
        await delay(RETRY_DELAY_MS);
        continue;
      }
      throw error;
    }

    if (attempt === 0 && TRANSIENT_HTTP_STATUSES.has(response.status)) {
      console.warn(`Analysis API returned ${response.status}; retrying once`);
      await response.body?.cancel();
      await delay(RETRY_DELAY_MS);
      continue;
    }

    return response;
  }

  throw new Error('Analysis API request did not complete');
}

function delay(milliseconds: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}
