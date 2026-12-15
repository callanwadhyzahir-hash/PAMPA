export type ImeiCheckStatus = 'CLEAN' | 'BLACKLISTED' | 'UNKNOWN' | 'FAILED';

export interface ParsedImeiCheck {
  status: ImeiCheckStatus;
  icloudLock: boolean | null;
  modelName: string | null;
}

const BLACKLIST_KEY = /black\s*list|blacklist|gsma|block|lost|stolen/i;
const FMI_KEY = /fmi|find\s*my|icloud|activation\s*lock/i;
const MODEL_KEYS = ['deviceName', 'modelName', 'model', 'modelDesc'];
/** Keys that describe the device but are not a theft flag (e.g. simLock is a carrier lock). */
const IGNORED_KEYS = /simlock|sim\s*lock/i;

const BAD_WORDS = /black|report|lost|stolen|barred|blocked|bloque/i;
const CLEAN_WORDS = /clean|not\s*(black|report|found)|no\b|limpio/i;

/** Reads a yes/no flag the provider may send as boolean, "ON"/"OFF" or free text. */
function readFlag(
  value: unknown,
  badWords: RegExp,
  cleanWords: RegExp,
): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return null;
  if (/^(on|yes|true)$/i.test(text)) return true;
  if (/^(off|no|false)$/i.test(text)) return false;
  if (cleanWords.test(text)) return false;
  if (badWords.test(text)) return true;
  return null;
}

/**
 * Maps an imeicheck.net "check" response to our status. The provider's
 * property names vary per service, so flags are found by key pattern and an
 * unrecognised answer is UNKNOWN (shown raw to the operator) rather than CLEAN.
 */
export function parseImeiCheckResponse(body: unknown): ParsedImeiCheck {
  const record = (body ?? {}) as Record<string, unknown>;
  const providerStatus =
    typeof record.status === 'string' ? record.status.toLowerCase() : '';
  // "unsuccessful": the provider has no data for this IMEI (final, retrying won't help).
  if (providerStatus === 'unsuccessful') {
    return { status: 'UNKNOWN', icloudLock: null, modelName: null };
  }
  // "failed", or still "waiting"/"processing" after we stopped polling.
  if (providerStatus && providerStatus !== 'successful') {
    return { status: 'FAILED', icloudLock: null, modelName: null };
  }
  const properties = (record.properties ?? {}) as Record<string, unknown>;

  let blacklisted: boolean | null = null;
  let icloudLock: boolean | null = null;
  for (const [key, value] of Object.entries(properties)) {
    if (IGNORED_KEYS.test(key)) continue;
    if (FMI_KEY.test(key)) {
      icloudLock ??= readFlag(
        value,
        /\bon\b|enabled|locked|active/i,
        /\boff\b|disabled|clean|inactive|unlocked|\bnone\b/i,
      );
    } else if (BLACKLIST_KEY.test(key)) {
      const flag = readFlag(value, BAD_WORDS, CLEAN_WORDS);
      if (flag === true) blacklisted = true;
      else if (flag === false && blacklisted === null) blacklisted = false;
    }
  }

  const modelKey = MODEL_KEYS.find(
    (key) => typeof properties[key] === 'string' && properties[key],
  );
  const modelName = modelKey
    ? String(properties[modelKey]).slice(0, 150)
    : null;

  const status: ImeiCheckStatus =
    blacklisted === true
      ? 'BLACKLISTED'
      : blacklisted === false
        ? 'CLEAN'
        : 'UNKNOWN';
  return { status, icloudLock, modelName };
}
