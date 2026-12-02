import { buildWebinarConfig, WebinarConfigEntry } from './webinar-config';

const entry = (fund_key: string, fund_value: unknown): WebinarConfigEntry => ({ fund_key, fund_value });

describe('buildWebinarConfig', () => {
  it('returns all three values when every key is set', () => {
    const result = buildWebinarConfig([
      entry('webinar_header', 'H1 FY27 Investor Update Call'),
      entry('webinar_text', 'A structured review of portfolio performance.'),
      entry('webinar_invite', 'https://zoom.us/j/123'),
    ]);

    expect(result).toEqual({
      visible: true,
      header: 'H1 FY27 Investor Update Call',
      text: 'A structured review of portfolio performance.',
      inviteUrl: 'https://zoom.us/j/123',
    });
  });

  it('is hidden when none of the keys are present', () => {
    const result = buildWebinarConfig([entry('fund_currency', 'INR')]);

    expect(result).toEqual({ visible: false, header: null, text: null, inviteUrl: null });
  });

  it('is hidden and does not throw for a null, undefined or empty config list', () => {
    expect(buildWebinarConfig(null).visible).toBeFalse();
    expect(buildWebinarConfig(undefined).visible).toBeFalse();
    expect(buildWebinarConfig([]).visible).toBeFalse();
  });

  it('shows with only a header', () => {
    const result = buildWebinarConfig([entry('webinar_header', 'Q3 Call')]);

    expect(result.visible).toBeTrue();
    expect(result.header).toBe('Q3 Call');
    expect(result.text).toBeNull();
  });

  it('shows with only text', () => {
    const result = buildWebinarConfig([entry('webinar_text', 'Details soon')]);

    expect(result.visible).toBeTrue();
    expect(result.header).toBeNull();
    expect(result.text).toBe('Details soon');
  });

  it('is hidden when only the invite link is set', () => {
    const result = buildWebinarConfig([entry('webinar_invite', 'https://zoom.us/j/123')]);

    expect(result.visible).toBeFalse();
  });

  it('trims values and treats whitespace-only values as missing', () => {
    const result = buildWebinarConfig([
      entry('webinar_header', '  Q3 Call  '),
      entry('webinar_text', '   '),
      entry('webinar_invite', '  '),
    ]);

    expect(result.header).toBe('Q3 Call');
    expect(result.text).toBeNull();
    expect(result.inviteUrl).toBeNull();
  });

  it('treats non-string values as missing', () => {
    const result = buildWebinarConfig([
      entry('webinar_header', 42),
      entry('webinar_text', null),
      entry('webinar_invite', { url: 'https://x.com' }),
    ]);

    expect(result).toEqual({ visible: false, header: null, text: null, inviteUrl: null });
  });

  it('ignores null entries inside the list', () => {
    const list = [null, entry('webinar_header', 'Q3 Call')] as unknown as WebinarConfigEntry[];

    expect(buildWebinarConfig(list).header).toBe('Q3 Call');
  });

  it('uses the first value when a key is duplicated', () => {
    const result = buildWebinarConfig([
      entry('webinar_header', 'First'),
      entry('webinar_header', 'Second'),
    ]);

    expect(result.header).toBe('First');
  });

  describe('invite URL validation', () => {
    const inviteFor = (value: string) =>
      buildWebinarConfig([entry('webinar_header', 'Call'), entry('webinar_invite', value)]).inviteUrl;

    it('accepts an https URL and returns the normalised href', () => {
      expect(inviteFor('https://teams.microsoft.com/l/meetup-join/abc')).toBe(
        'https://teams.microsoft.com/l/meetup-join/abc',
      );
      expect(inviteFor('HTTPS://Zoom.US/j/1')).toBe('https://zoom.us/j/1');
    });

    it('rejects plain http', () => {
      expect(inviteFor('http://zoom.us/j/1')).toBeNull();
    });

    it('rejects javascript: and data: URLs', () => {
      expect(inviteFor('javascript:alert(1)')).toBeNull();
      expect(inviteFor('data:text/html,<script>alert(1)</script>')).toBeNull();
    });

    it('rejects URLs that carry credentials', () => {
      expect(inviteFor('https://user:pass@zoom.us/j/1')).toBeNull();
      expect(inviteFor('https://user@zoom.us/j/1')).toBeNull();
    });

    it('rejects values that are not URLs', () => {
      expect(inviteFor('??')).toBeNull();
      expect(inviteFor('zoom.us/j/1')).toBeNull();
    });
  });
});
