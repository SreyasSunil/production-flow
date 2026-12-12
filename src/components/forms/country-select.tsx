"use client";

import * as React from "react";
import { Select } from "@/components/ui/input";
import { COUNTRIES, countryName } from "@/lib/countries";

/**
 * Country picker for branches, visa types, projects and trips. Values are stored by name; an older
 * free-text value that isn't in the list stays selectable so editing never loses it.
 */
export function CountrySelect({
  value,
  onChange,
  placeholder = "Choose a country",
  id,
  ariaLabel,
  required,
}: {
  value: string | null | undefined;
  onChange: (value: string) => void;
  placeholder?: string;
  id?: string;
  ariaLabel?: string;
  required?: boolean;
}) {
  const current = countryName(value) ?? "";
  const known = COUNTRIES.some((country) => country.name === current);
  return (
    <Select id={id} value={current} onChange={(event) => onChange(event.target.value)} aria-label={ariaLabel} required={required}>
      <option value="">{placeholder}</option>
      {!known && current ? <option value={current}>{current}</option> : null}
      {COUNTRIES.map((country) => (
        <option key={country.key} value={country.name}>
          {country.name} ({country.short})
        </option>
      ))}
    </Select>
  );
}
