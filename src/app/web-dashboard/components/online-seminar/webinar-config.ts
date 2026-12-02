/** One row of a fund's `fund_configuration_classes`, as it arrives from the API. */
export interface WebinarConfigEntry {
  fund_key: string;
  fund_value: unknown;
}

/** What the dashboard webinar banner needs to render for the selected fund. */
export interface WebinarConfig {
  visible: boolean;
  header: string | null;
  text: string | null;
  inviteUrl: string | null;
}

export const WEBINAR_HEADER_KEY = 'webinar_header';
export const WEBINAR_TEXT_KEY = 'webinar_text';
export const WEBINAR_INVITE_KEY = 'webinar_invite';

/**
 * Turns a fund's config list into the banner's view model.
 * Blank or non-string values count as missing; the first value wins for a duplicated key.
 * The banner is visible only when there is a header or text to explain it.
 */
export function buildWebinarConfig(entries: readonly WebinarConfigEntry[] | null | undefined): WebinarConfig {
  const list = entries ?? [];
  const header = readText(list, WEBINAR_HEADER_KEY);
  const text = readText(list, WEBINAR_TEXT_KEY);
  const inviteUrl = toSafeInviteUrl(readText(list, WEBINAR_INVITE_KEY));

  return { visible: header !== null || text !== null, header, text, inviteUrl };
}

function readText(entries: readonly WebinarConfigEntry[], key: string): string | null {
  const value = entries.find((entry) => entry?.fund_key === key)?.fund_value;
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** Accepts only https links without embedded credentials; returns the normalised href. */
function toSafeInviteUrl(value: string | null): string | null {
  if (!value) {
    return null;
  }
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}
