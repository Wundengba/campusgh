import { PHONE_COUNTRIES } from "../utils/internationalPhone.js";
import "./PhoneNumberField.css";

export function PhoneNumberField({
  country,
  onCountryChange,
  value,
  onChange,
  disabled = false,
}) {
  return (
    <div className="phone-number-field">
      <label className="phone-country">
        <span className="visually-hidden">Country</span>
        <select
          value={country}
          onChange={(event) => onCountryChange(event.target.value)}
          autoComplete="country"
          disabled={disabled}
        >
          {PHONE_COUNTRIES.map((entry) => (
            <option key={entry.country} value={entry.country}>
              {entry.name} (+{entry.callingCode})
            </option>
          ))}
        </select>
      </label>
      <label className="phone-national">
        <span className="visually-hidden">Phone number</span>
        <input
          type="tel"
          value={value}
          onChange={onChange}
          autoComplete="tel-national"
          inputMode="tel"
          maxLength={24}
          placeholder="Phone number"
          disabled={disabled}
        />
      </label>
    </div>
  );
}
