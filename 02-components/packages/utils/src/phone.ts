import { AsYouType, isSupportedCountry, parsePhoneNumberFromString, type PhoneNumber } from 'libphonenumber-js/max';

function hasInvalidCountryCode(value: string) {
  if (!/^\+?[\d\s().-]*$/.test(value)) return false;
  if (!value.startsWith('+')) return /\d/.test(value);
  // 不完整的 +12 仍能识别区号 +1，应提示号码格式。
  const phone = new AsYouType();
  phone.input(value);
  return !phone.getCallingCode();
}

export type InvitationPhoneConfig = {
  countries: readonly string[];
  siteRegion?: 'cn' | 'global';
};

export function parseInvitationPhoneNumber(
  value: string,
  config?: InvitationPhoneConfig
): { number: string; unsupportedCountry: boolean } | { invalidCountryCode: boolean } {
  const internationalInput = value.replace(/^tel:\s*(?=\+)/i, '').replace(/^00\s*(?=\d)/, '+');
  const phone = parsePhoneNumberFromString(internationalInput, { extract: false });
  if (phone?.isValid() && !phone.ext) {
    const unsupportedCountry =
      config?.siteRegion === 'global' &&
      config.countries.length > 0 &&
      (!phone.country || !config.countries.includes(phone.country));
    return { number: phone.number, unsupportedCountry };
  }
  if (
    config?.siteRegion === 'cn' &&
    config.countries.includes('CN') &&
    /^\d{11}$/.test(value.replace(/[\s().-]/g, ''))
  ) {
    const localPhone = onlyMainlandMatch(
      matchInvitationPhones(value, config.countries, { maxMatches: 1 }),
      config.siteRegion
    );
    if (localPhone?.getType() === 'MOBILE') return { number: localPhone.number, unsupportedCountry: false };
  }
  return { invalidCountryCode: hasInvalidCountryCode(internationalInput) };
}

// 仅用于展示：国家码与号码间保留一个空格，非完整国际号码（含脱敏值）原样返回。
export function formatPhoneForDisplay(account: string): string {
  try {
    const phone = parsePhoneNumberFromString(account, { extract: false });
    if (!phone?.countryCallingCode || !phone.nationalNumber || phone.ext) return account;
    return `+${phone.countryCallingCode} ${phone.nationalNumber}`;
  } catch {
    return account;
  }
}

const MAX_INVITATION_PHONE_CANDIDATES = 5;
const INVITATION_CANDIDATE_PHONE_TYPES: ReadonlySet<NonNullable<ReturnType<PhoneNumber['getType']>>> = new Set([
  'MOBILE',
  'FIXED_LINE_OR_MOBILE',
]);

function isInvitationCandidatePhone(phone: PhoneNumber) {
  const type = phone.getType();
  return !type || INVITATION_CANDIDATE_PHONE_TYPES.has(type);
}

function matchInvitationPhones(
  value: string,
  countries: readonly string[],
  options?: { candidateOnly?: boolean; maxMatches?: number }
) {
  if (!/^[\d\s().-]+$/.test(value) || !/\d/.test(value) || /^00\s*\d/.test(value)) return [];
  const matches = new Map<string, { country: string; phone: PhoneNumber }>();
  for (const country of countries) {
    if (!isSupportedCountry(country)) continue;
    const phone = parsePhoneNumberFromString(value, { defaultCountry: country, extract: false });
    if (phone?.country !== country || !phone.isValid() || phone.ext) continue;
    if (options?.candidateOnly && !isInvitationCandidatePhone(phone)) continue;
    matches.set(phone.number, { country, phone });
    if (options?.maxMatches && matches.size > options.maxMatches) return [];
  }
  return [...matches.values()];
}

function onlyMainlandMatch(
  matches: ReturnType<typeof matchInvitationPhones>,
  siteRegion: InvitationPhoneConfig['siteRegion']
) {
  const match = matches[0];
  return siteRegion === 'cn' && matches.length === 1 && match?.country === 'CN' ? match.phone : undefined;
}

export function getInvitationPhoneCandidates(value: string, config: InvitationPhoneConfig) {
  if ('number' in parseInvitationPhoneNumber(value, config)) return [];
  const matches = matchInvitationPhones(value, config.countries, {
    candidateOnly: true,
    maxMatches: MAX_INVITATION_PHONE_CANDIDATES,
  });
  return matches.map(({ country, phone }) => ({
    country,
    callingCode: '+' + phone.countryCallingCode,
    number: phone.number,
  }));
}
