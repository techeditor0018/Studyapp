import 'dotenv/config';
import {
  getInferwayApiKey,
  INFERWAY_BASE_URL,
  INFERWAY_DEFAULT_MODEL,
  streamInferwayCompletion,
} from '../server/inferway.ts';

async function main() {
  if (!getInferwayApiKey()) {
    console.error(
      'Missing INFERWAY_API_KEY in environment (.env). Add INFERWAY_API_KEY to .env and re-run this smoke test.'
    );
    process.exit(1);
  }

  console.log(`Streaming from ${INFERWAY_BASE_URL} using model "${INFERWAY_DEFAULT_MODEL}"...\n`);

  const result = await streamInferwayCompletion({
    prompt: 'Say hello in one short sentence and confirm streaming works.',
    systemInstruction: 'You are a concise, helpful assistant.',
    onDelta: (token) => {
      process.stdout.write(token);
    },
  });

  console.log(`\n\nDone (model=${result.model}, ttft=${result.ttftMs}ms, total=${result.totalMs}ms).`);
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error('\nSmoke test failed:', message);
  process.exit(1);
});
