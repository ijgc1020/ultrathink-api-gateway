// Public examples stay on the demo host even if a shell has payment credentials.
export async function demo(name, params) {
  if (!['equity-dd', 'prediction-edge', 'token-verdict'].includes(name)) throw new Error('Unknown demo');
  const url = new URL('/v1/demo/' + name, 'https://api.eurocompliancestudio.com');
  url.search = new URLSearchParams(params);
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(30_000),
    redirect: 'error',
  });
  if (response.status === 402) throw new Error('Outside the free sample. Stopped before payment.');
  if (response.status !== 200) throw new Error(`HTTP ${response.status}. No result available.`);
  const data = await response.json();
  if (data?.tier !== 'free_sandbox_demo' || data.error || data.partial || !Array.isArray(data.sources_checked)) {
    throw new Error('Incomplete demo response.');
  }
  return data;
}

export async function scan(inputs, summarize) {
  const rows = [];
  for (const input of new Set(inputs)) {
    try {
      rows.push(await summarize(input));
    } catch (error) {
      console.error('%s — %s', input, error.message);
      process.exitCode = 1;
    }
  }
  if (rows.length) console.table(rows);
}
