import { describe, expect, it } from 'vitest';

import { createConfig } from '../../src/config/index.js';

describe('platform allowlist', () => {
  it('preserves the complete platform catalog when not configured', () => {
    const config = createConfig();

    expect(config.PLATFORMS.gh).toBe('https://github.com');
    expect(config.PLATFORMS.hf).toBe('https://huggingface.co');
    expect(config.PLATFORMS['ip-openai']).toBe('https://api.openai.com');
  });

  it('keeps only explicitly allowed platform keys', () => {
    const config = createConfig({
      ALLOWED_PLATFORMS: 'gh, hf, npm, pypi, pypi-files, cr-docker, cr-ghcr'
    });

    expect(Object.keys(config.PLATFORMS).sort()).toEqual(
      ['cr-docker', 'cr-ghcr', 'gh', 'hf', 'npm', 'pypi', 'pypi-files'].sort()
    );
    expect(config.PLATFORMS['ip-openai']).toBeUndefined();
    expect(config.PLATFORMS.gitlab).toBeUndefined();
  });

  it('supports wildcard configuration for compatibility', () => {
    const config = createConfig({ ALLOWED_PLATFORMS: '*' });

    expect(config.PLATFORMS.gh).toBe('https://github.com');
    expect(config.PLATFORMS['ip-anthropic']).toBe('https://api.anthropic.com');
  });

  it('fails closed when an explicit allowlist contains only unknown platforms', () => {
    const config = createConfig({ ALLOWED_PLATFORMS: 'not-a-platform' });

    expect(config.PLATFORMS).toEqual({});
  });
});
