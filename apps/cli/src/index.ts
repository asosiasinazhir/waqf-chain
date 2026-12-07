#!/usr/bin/env node
import { createCliProgram } from './program.js';

const program = createCliProgram();
program.parseAsync(process.argv).catch((err) => {
  console.error('❌ Error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
