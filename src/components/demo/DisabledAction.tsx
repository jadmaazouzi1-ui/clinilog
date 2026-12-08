import { useId } from "react";

/**
 * A control that exists in the real app but is off in sample mode. It stays
 * focusable so keyboard and screen reader users get the reason too: the
 * reason is its accessible description and shows as a tooltip on hover or
 * focus.
 */
export default function DisabledAction({
  label,
  reason,
  className = "btn btn-sm btn-secondary",
  ariaLabel,
}: {
  label: string;
  reason: string;
  className?: string;
  ariaLabel?: string;
}) {
  const id = useId();
  return (
    <span className="demo-tip">
      <button type="button" className={className} aria-disabled="true" aria-label={ariaLabel} aria-describedby={id} data-demo-disabled="">
        {label}
      </button>
      <span role="tooltip" id={id} className="demo-tip-text">
        {reason}
      </span>
    </span>
  );
}

export const DEMO_REASONS = {
  export: "Export is off in sample mode. Create an account to export your own entries.",
  edit: "Editing is off for sample entries. Create an account to log and edit your own.",
  delete: "Deleting is off for sample entries. Your own entries can be deleted any time.",
  settings: "Settings belong to a real account. Create one to change them.",
  billing: "Plans and billing need an account. Logging hours is free.",
  dismiss: "Dismissing checks is saved to an account, so it is off in sample mode.",
} as const;
