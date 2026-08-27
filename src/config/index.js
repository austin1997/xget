/**
 * Xget - High-performance acceleration engine for developer resources
 * Copyright (C) Xi Xu
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program. If not, see <https://www.gnu.org/licenses/>.
 */

import { PLATFORMS } from './platform-catalog.js';

/**
 * Parses an environment value as an integer at or above the configured minimum.
 * @param {unknown} value Environment value.
 * @param {number} fallback Fallback used for missing or invalid values.
 * @param {number} minimum Smallest accepted integer.
 * @returns {number} Parsed integer or fallback.
 */
function parseIntegerAtLeast(value, fallback, minimum = 1) {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= minimum ? parsed : fallback;
}

/**
 * Parses an environment value as a positive integer.
 * @param {unknown} value Environment value.
 * @param {number} fallback Fallback used for missing or invalid values.
 * @returns {number} Parsed positive integer or fallback.
 */
function parsePositiveInteger(value, fallback) {
  return parseIntegerAtLeast(value, fallback, 1);
}

/**
 * Restricts the platform catalog when ALLOWED_PLATFORMS is configured.
 * Missing configuration preserves upstream-compatible behavior. An explicitly
 * configured list is fail-closed: unknown names are ignored and an all-invalid
 * list enables no upstreams.
 * @param {unknown} value Comma-separated platform keys or '*'.
 * @returns {{ [key: string]: string }} Allowed platform map.
 */
function resolveAllowedPlatforms(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    return PLATFORMS;
  }

  const requestedPlatforms = value
    .split(',')
    .map(platform => platform.trim())
    .filter(Boolean);

  if (requestedPlatforms.includes('*')) {
    return PLATFORMS;
  }

  const allowed = new Set(requestedPlatforms);
  return Object.fromEntries(Object.entries(PLATFORMS).filter(([key]) => allowed.has(key)));
}

/**
 * Security-related configuration options for request validation and CORS.
 * @typedef {object} SecurityConfig
 * @property {string[]} ALLOWED_METHODS - List of allowed HTTP methods for incoming requests
 * @property {string[]} ALLOWED_ORIGINS - List of allowed CORS origins (use ['*'] for all origins)
 * @property {number} MAX_PATH_LENGTH - Maximum allowed URL path length in characters
 */

/**
 * Complete application configuration object with runtime settings.
 * @typedef {object} ApplicationConfig
 * @property {number} TIMEOUT_SECONDS - Request timeout in seconds (default: 30)
 * @property {number} MAX_RETRIES - Maximum number of retry attempts for failed requests (default: 3)
 * @property {number} RETRY_DELAY_MS - Delay between retry attempts in milliseconds (default: 1000)
 * @property {number} CACHE_DURATION - Fallback cache duration in seconds for mutable successful responses (default: 300)
 * @property {SecurityConfig} SECURITY - Security-related configurations
 * @property {{ [key: string]: string }} PLATFORMS - Allowed platform base URL mappings
 */

/**
 * Creates application configuration with environment variable overrides.
 *
 * Environment variable mapping:
 * - TIMEOUT_SECONDS - Override default timeout (default: 30)
 * - MAX_RETRIES - Override max retry attempts (default: 3)
 * - RETRY_DELAY_MS - Override retry delay (default: 1000)
 * - CACHE_DURATION - Override fallback mutable cache TTL (default: 300)
 * - ALLOWED_METHODS - Comma-separated HTTP methods (default: GET,HEAD)
 * - ALLOWED_ORIGINS - Comma-separated CORS origins (default: *)
 * - MAX_PATH_LENGTH - Override max path length (default: 2048)
 * - ALLOWED_PLATFORMS - Comma-separated platform keys; missing means all, '*' means all
 * @param {Record<string, unknown>} env Environment variables from the runtime.
 * @returns {ApplicationConfig} Complete application configuration with applied overrides.
 */
export function createConfig(env = {}) {
  const allowedMethods =
    typeof env.ALLOWED_METHODS === 'string'
      ? env.ALLOWED_METHODS.split(',')
          .map(method => method.trim())
          .filter(Boolean)
      : ['GET', 'HEAD'];
  const allowedOrigins =
    typeof env.ALLOWED_ORIGINS === 'string'
      ? env.ALLOWED_ORIGINS.split(',')
          .map(origin => origin.trim())
          .filter(Boolean)
      : ['*'];

  return {
    TIMEOUT_SECONDS: parsePositiveInteger(env.TIMEOUT_SECONDS, 30),
    MAX_RETRIES: parsePositiveInteger(env.MAX_RETRIES, 3),
    RETRY_DELAY_MS: parseIntegerAtLeast(env.RETRY_DELAY_MS, 1000, 0),
    CACHE_DURATION: parsePositiveInteger(env.CACHE_DURATION, 300),
    SECURITY: {
      ALLOWED_METHODS: allowedMethods.length ? allowedMethods : ['GET', 'HEAD'],
      ALLOWED_ORIGINS: allowedOrigins.length ? allowedOrigins : ['*'],
      MAX_PATH_LENGTH: parsePositiveInteger(env.MAX_PATH_LENGTH, 2048)
    },
    PLATFORMS: resolveAllowedPlatforms(env.ALLOWED_PLATFORMS)
  };
}

/**
 * Default application configuration instance.
 * @type {ApplicationConfig}
 */
export const CONFIG = createConfig();
