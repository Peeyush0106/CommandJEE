"use client";

import { AsYouType, getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { useEffect, useMemo, useRef, useState } from "react";

type Props = {
  id: string;
  value: string;
  onChange: (value: string) => void;
  defaultCountry?: CountryCode;
  required?: boolean;
  numberLabel?: string;
  disabled?: boolean;
};

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

const countries = getCountries()
  .map((country) => ({
    country,
    name: countryNames.of(country) ?? country,
    callingCode: getCountryCallingCode(country),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

export default function PhoneNumberInput({ id, value, onChange, defaultCountry = "IN", required = false, numberLabel = "Phone number", disabled = false }: Props) {
  const parsedValue = parsePhoneNumberFromString(value);
  const [country, setCountry] = useState<CountryCode>(parsedValue?.country ?? defaultCountry);
  const [nationalDigits, setNationalDigits] = useState(parsedValue?.nationalNumber ?? value.replace(/\D/g, ""));
  const [countrySearch, setCountrySearch] = useState("");
  const [countryMenuOpen, setCountryMenuOpen] = useState(false);
  const lastEmittedValue = useRef<string | null>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const countryOptionRefs = useRef<HTMLButtonElement[]>([]);

  useEffect(() => {
    if (value === lastEmittedValue.current) return;
    const parsed = parsePhoneNumberFromString(value);
    if (parsed) {
      if (parsed.country) setCountry(parsed.country);
      setNationalDigits(parsed.nationalNumber);
    } else if (!value) {
      setNationalDigits("");
    } else {
      const digits = value.replace(/\D/g, "");
      const match = countries.find((entry) => value.startsWith(`+${entry.callingCode}`));
      if (match) {
        setCountry(match.country);
        setNationalDigits(digits.slice(match.callingCode.length));
      } else {
        setNationalDigits(digits);
      }
    }
  }, [value]);

  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) setCountryMenuOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, []);

  const selectedCountry = countries.find((entry) => entry.country === country) ?? countries[0];
  const matchingCountries = useMemo(() => {
    const query = countrySearch.trim().toLocaleLowerCase().replace(/^\+/, "");
    if (!query) return countries;
    return countries.filter(({ country: code, name, callingCode }) =>
      name.toLocaleLowerCase().includes(query)
      || code.toLocaleLowerCase().includes(query)
      || callingCode.startsWith(query));
  }, [countrySearch]);

  const emitNumber = (digits: string, selectedCountry: CountryCode) => {
    const formatter = new AsYouType(selectedCountry);
    formatter.input(digits);
    const nextValue = digits ? formatter.getNumberValue() ?? `+${getCountryCallingCode(selectedCountry)}${digits}` : "";
    lastEmittedValue.current = nextValue;
    onChange(nextValue);
  };

  const changeNumber = (input: string) => {
    if (input.trimStart().startsWith("+")) {
      const parsed = parsePhoneNumberFromString(input);
      if (parsed) {
        if (parsed.country) setCountry(parsed.country);
        setNationalDigits(parsed.nationalNumber);
        lastEmittedValue.current = parsed.number;
        onChange(parsed.number);
        return;
      }
    }
    const digits = input.replace(/\D/g, "").slice(0, 15 - selectedCountry.callingCode.length);
    setNationalDigits(digits);
    emitNumber(digits, country);
  };

  const selectCountry = (nextCountry: CountryCode) => {
    setCountry(nextCountry);
    emitNumber(nationalDigits.slice(0, 15 - getCountryCallingCode(nextCountry).length), nextCountry);
    setCountrySearch("");
    setCountryMenuOpen(false);
  };

  const formattedNumber = nationalDigits ? new AsYouType(country).input(nationalDigits) : "";

  return (
    <div className="phone-number-input">
      <div className="phone-country-picker" ref={pickerRef}>
        <label className="label" htmlFor={`${id}-country`}>Country code</label>
        {!countryMenuOpen && <span className={`fi fi-${country.toLowerCase()} phone-country-flag`} aria-hidden="true" />}
        <input
          id={`${id}-country`}
          name="tel-country-code"
          className={`field phone-country-field${countryMenuOpen ? " searching" : ""}`}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={countryMenuOpen}
          aria-controls={`${id}-country-options`}
          autoComplete="tel-country-code"
          placeholder="Search country or code"
          disabled={disabled}
          value={countryMenuOpen ? countrySearch : `+${selectedCountry.callingCode}`}
          onFocus={() => { setCountrySearch(""); setCountryMenuOpen(true); }}
          onChange={(event) => { setCountrySearch(event.target.value); setCountryMenuOpen(true); }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setCountryMenuOpen(false);
            if (event.key === "ArrowDown" && countryMenuOpen && matchingCountries.length) {
              event.preventDefault();
              countryOptionRefs.current[0]?.focus();
            }
          }}
        />
        {countryMenuOpen && (
          <div className="phone-country-options" id={`${id}-country-options`} role="listbox" aria-label="Countries">
            {matchingCountries.length ? matchingCountries.map((entry, index) => (
              <button
                key={entry.country}
                ref={(element) => { if (element) countryOptionRefs.current[index] = element; }}
                type="button"
                disabled={disabled}
                role="option"
                aria-selected={entry.country === country}
                className="phone-country-option"
                onClick={() => selectCountry(entry.country)}
              >
                <span className="phone-country-identity"><span className={`fi fi-${entry.country.toLowerCase()}`} aria-hidden="true" /><span>{entry.name}</span></span>
                <span className="phone-country-code">+{entry.callingCode}</span>
              </button>
            )) : <p className="phone-country-empty">No matching countries</p>}
          </div>
        )}
      </div>
      <div>
        <label className="label" htmlFor={id}>{numberLabel}</label>
        <input
          id={id}
          name="tel-national"
          className="field"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          required={required}
          disabled={disabled}
          placeholder={country === "IN" ? "XXXXX XXXXX" : "Phone number"}
          value={formattedNumber}
          onChange={(event) => changeNumber(event.target.value)}
        />
      </div>
    </div>
  );
}
