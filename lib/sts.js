'use strict';
const crypto = require('node:crypto');

/**
 * DEMO TOKEN GENERATOR - NOT A REAL STS TOKEN.
 *
 * Real STS tokens (IEC 62055-41) are 20 digits encrypted with the meter's
 * decoder key, derived from your vending key, supply group code, key revision,
 * tariff index and meter number. Those keys come from the STS Association /
 * your key management centre and must live in an HSM or certified key
 * management system, never in this repository.
 *
 * To go live, replace generateToken() with a call to your certified token
 * engine (or a module that talks to your HSM) and keep the return shape:
 *   { token: "1234 5678 9012 3456 7890", demo: false }
 *
 * The rest of the application only depends on that shape, so nothing else
 * needs to change when the real engine is wired in.
 */

const ENGINE = 'demo';

/** Meter numbers must be digits; spaces and dashes from data entry are ignored. */
function normalizeMeter(meterNo) {
  const digits = String(meterNo ?? '').replace(/[\s-]/g, '');
  if (!/^\d{6,20}$/.test(digits)) throw new Error('Meter number must contain 6 to 20 digits.');
  return digits;
}

/**
 * Builds a 20-digit demo token in the standard five-group layout.
 * @param {{meterNo: string, kwh?: number, amount?: number, time?: string, currency?: string}} ctx
 * @returns {{token: string, demo: boolean, engine: string}}
 */
function generateToken(ctx = {}) {
  normalizeMeter(ctx.meterNo); // fail fast on unusable meter numbers
  const groups = Array.from({ length: 5 }, () => String(crypto.randomInt(0, 10000)).padStart(4, '0'));
  return { token: groups.join(' '), demo: true, engine: ENGINE };
}

/** Name of the active token engine, shown in the UI and in /api/health. */
const describeEngine = () => ({ engine: ENGINE, demo: ENGINE === 'demo' });

module.exports = { generateToken, describeEngine, normalizeMeter };
