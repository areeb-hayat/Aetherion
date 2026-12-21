import { writeFileSync } from 'node:fs';
import { developmentSpecsMarkdown } from './devDoc';
// node scripts/dev-specs.mjs [out]: rewrites docs/DEVELOPMENT_SPECS.md from the tables
writeFileSync(process.argv[2] ?? '../docs/DEVELOPMENT_SPECS.md', developmentSpecsMarkdown());
console.log('wrote', process.argv[2] ?? '../docs/DEVELOPMENT_SPECS.md');
