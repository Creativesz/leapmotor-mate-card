import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { SCRIPT_CONFIG } from '../../src/core/ha-script';

describe('helper script', () => {
  it('the README copy matches the script the card installs', () => {
    const readme = fs.readFileSync('README.md', 'utf8');
    const strings = JSON.stringify(SCRIPT_CONFIG).match(/"\{\{[^"]*\}\}"/g)!;
    expect(strings.length).toBeGreaterThan(5);
    // Prettier writes the YAML with single quotes.
    for (const s of strings) expect(readme).toContain(`'${s.slice(1, -1)}'`);
    expect(readme).toContain(`alias: ${SCRIPT_CONFIG.alias}`);
    expect(readme).toContain('timeout: 90');
  });
});
