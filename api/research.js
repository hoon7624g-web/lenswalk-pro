import Anthropic from '@anthropic-ai/sdk';
import { createQuota } from '../lib/quota.js';
import { createResearchApi } from '../lib/research-api.js';

// The key stays in the server's environment. It is never sent to the page or written to a log.
function connect() {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) return null;
  // The handler ends the call first, so a slow answer is not sent (and paid for) twice.
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 110_000, logLevel: 'off' });
  return (body, signal) => client.messages.create(body, { signal });
}

export default createResearchApi({
  connect,
  quota: createQuota({ perVisitor: 5, perDay: 60, together: 3 }),
});
