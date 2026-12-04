import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';

/** Asks questions in the terminal, with an option to hide what is typed. */
export function createPrompt() {
  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) process.stdout.write(chunk);
      done();
    },
  });
  const reader = createInterface({ input: process.stdin, output, terminal: true });
  reader.on('SIGINT', () => process.exit(130)); // Ctrl+C

  return {
    ask: async (question) => (await reader.question(question)).trim(),
    async askHidden(question) {
      process.stdout.write(question);
      hidden = true;
      const answer = await reader.question('');
      hidden = false;
      process.stdout.write('\n');
      return answer;
    },
    close: () => reader.close(),
  };
}
