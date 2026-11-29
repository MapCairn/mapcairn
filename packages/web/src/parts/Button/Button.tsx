// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ButtonHTMLAttributes } from "react";
import { Icon, type IconComponent } from "../Icon/Icon";
import { button } from "./Button.css";

/** Props for {@link Button}. */
export interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  /** A leading icon, imported by name from `@phosphor-icons/react`. */
  readonly icon?: IconComponent;
  /** Flips the leading icon when the page reads right to left, for one that points along the reading direction. */
  readonly mirrorInRtl?: boolean;
}

/**
 * The reference host's text button: the accent fill, at least 48 px tall, with
 * the focus ring. It is always `type="button"`, so it never submits a form by
 * accident, and its name is its text.
 */
export function Button({
  icon,
  mirrorInRtl = false,
  className,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type="button"
      className={className ? `${button} ${className}` : button}
    >
      {icon ? <Icon icon={icon} mirrorInRtl={mirrorInRtl} /> : null}
      {children}
    </button>
  );
}
