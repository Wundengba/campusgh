import { useState } from "react";
import "./PasswordVisibilityInput.css";

export function PasswordVisibilityInput(props) {
  const [visible, setVisible] = useState(false);

  return (
    <span className="password-visibility-field">
      <input {...props} type={visible ? "text" : "password"} />
      <button
        className="password-visibility-toggle"
        type="button"
        aria-label={visible ? "Hide password" : "Show password"}
        title={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        disabled={props.disabled}
        onClick={() => setVisible((current) => !current)}
      >
        {visible ? "Hide" : "Show"}
      </button>
    </span>
  );
}
