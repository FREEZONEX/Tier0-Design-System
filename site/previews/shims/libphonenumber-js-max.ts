// Lightweight shim for libphonenumber-js/max used only when bundling component previews
export class AsYouType {
  input(text: string) {
    return text;
  }
}
export function isSupportedCountry() {
  return false;
}
export function parsePhoneNumberFromString() {
  return undefined;
}
export function isValidPhoneNumber() {
  return false;
}
export function getCountryCallingCode() {
  return '';
}
export function getCountries() {
  return [];
}
export default { AsYouType, isSupportedCountry, parsePhoneNumberFromString, isValidPhoneNumber, getCountryCallingCode, getCountries };
