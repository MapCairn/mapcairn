// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ReadingDirection } from "@mapcairn/core";
import { render, type TemplateResult } from "lit";
import {
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useReadingDirection } from "../../src/hooks/useReadingDirection";
import {
  ARROW_U_UP_LEFT_ICON,
  COPY_ICON,
  GPS_FIX_ICON,
  INFO_ICON,
  MAP_PIN_ICON,
  RULER_ICON,
  TRASH_ICON,
  X_ICON,
} from "../../src/lit/icons.generated";
import { Leaf } from "../../src/lit/Leaf";
import type { LeafPart } from "../../src/lit/leafPart";
import { VisuallyHidden } from "../../src/ui";
import { buttonTemplate } from "../../src/ui/Button/buttonTemplate";
import { iconButtonTemplate } from "../../src/ui/IconButton/iconButtonTemplate";
import * as segmented from "../../src/ui/SegmentedControl/SegmentedControl.css";
import type { SegmentedControlElement } from "../../src/ui/SegmentedControl/SegmentedControlElement";
import * as slider from "../../src/ui/Slider/Slider.css";
import { statusMessagePart } from "../../src/ui/StatusMessage/statusMessagePart";
import type { StatusMessageProps } from "../../src/ui/StatusMessage/statusMessageProps";
import * as switchStyles from "../../src/ui/Switch/Switch.css";
import type { ComponentName } from "./componentNames";
import * as styles from "./fixture.css";

/** Does nothing: the demo messages stay on the page so every state stays visible. */
function keep(): undefined {
  return undefined;
}

/** One labelled state of a component. */
function State({
  label,
  wide = false,
  children,
}: {
  readonly label: string;
  readonly wide?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <li className={wide ? styles.wideState : styles.state}>
      {children}
      <span className={styles.caption}>{label}</span>
    </li>
  );
}

/** One component's demo: an h3, what it shows, and its states. */
function Demo({
  name,
  description,
  children,
}: {
  readonly name: ComponentName;
  readonly description: string;
  readonly children: ReactNode;
}) {
  return (
    <div className={styles.demo} data-testid={`demo-${name}`}>
      <h3 className={styles.subTitle}>{name}</h3>
      <p className={styles.prose}>{description}</p>
      {children}
    </div>
  );
}

/**
 * Draws a Lit template the interface uses (a button or an icon button) in the
 * page. The element's parts draw them from templates, so the fixture shows the
 * same markup, with no box of its own.
 */
function Template({ template }: { readonly template: TemplateResult }) {
  const host = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (host.current) {
      render(template, host.current);
    }
  });
  return <div ref={host} className={styles.templateHost} />;
}

function IconButtonDemo() {
  const [measuring, setMeasuring] = useState(true);
  return (
    <Demo
      name="IconButton"
      description="Named for its action, 48px square or 44px when compact. Pressed adds a tint and a bar, so it never relies on colour."
    >
      <ul className={styles.states}>
        <State label="Default">
          <Template
            template={iconButtonTemplate({
              label: "Copy coordinates",
              icon: COPY_ICON,
              onClick: keep,
              size: "control",
            })}
          />
        </State>
        <State label="Pressed (toggles)">
          <Template
            template={iconButtonTemplate({
              label: "Measure",
              icon: RULER_ICON,
              size: "control",
              pressed: measuring,
              onClick: () => setMeasuring((value) => !value),
            })}
          />
        </State>
        <State label="Expanded">
          <Template
            template={iconButtonTemplate({
              label: "Map credits",
              icon: INFO_ICON,
              size: "control",
              expanded: true,
              onClick: keep,
            })}
          />
        </State>
        <State label="Busy">
          <Template
            template={iconButtonTemplate({
              label: "Locate me",
              icon: GPS_FIX_ICON,
              size: "control",
              busy: true,
              onClick: keep,
            })}
          />
        </State>
        <State label="Disabled">
          <Template
            template={iconButtonTemplate({
              label: "Undo last point",
              icon: ARROW_U_UP_LEFT_ICON,
              size: "control",
              mirrorInRtl: true,
              disabled: true,
              onClick: keep,
            })}
          />
        </State>
        <State label="Compact">
          <Template
            template={iconButtonTemplate({
              label: "Close",
              icon: X_ICON,
              size: "compact",
              onClick: keep,
            })}
          />
        </State>
      </ul>
    </Demo>
  );
}

function ButtonDemo() {
  return (
    <Demo
      name="Button"
      description="A text button, at least 48px tall. Busy keeps the label, so the name never changes. Disabled stays focusable so its name can still be found."
    >
      <ul className={styles.states}>
        <State label="Primary">
          <Template
            template={buttonTemplate({
              variant: "primary",
              label: "Drop pin",
              icon: MAP_PIN_ICON,
              onClick: keep,
            })}
          />
        </State>
        <State label="Secondary">
          <Template
            template={buttonTemplate({
              variant: "secondary",
              label: "Copy link",
              icon: COPY_ICON,
              onClick: keep,
            })}
          />
        </State>
        <State label="Quiet">
          <Template
            template={buttonTemplate({
              variant: "quiet",
              label: "Clear",
              icon: TRASH_ICON,
              onClick: keep,
            })}
          />
        </State>
        <State label="Busy">
          <Template
            template={buttonTemplate({
              variant: "primary",
              label: "Searching",
              busy: true,
              onClick: keep,
            })}
          />
        </State>
        <State label="Disabled">
          <Template
            template={buttonTemplate({
              variant: "primary",
              label: "Delete pin",
              icon: TRASH_ICON,
              disabled: true,
              onClick: keep,
            })}
          />
        </State>
      </ul>
    </Demo>
  );
}

function StatusMessage(props: StatusMessageProps) {
  return <Leaf part={statusMessagePart} props={props} />;
}

function StatusMessageDemo() {
  const [dismissals, setDismissals] = useState(0);
  const [retries, setRetries] = useState(0);
  return (
    <Demo
      name="StatusMessage"
      description="An icon, text and a dismiss button, so the kind is never shown by colour alone. Info and success are polite status messages; an error is an alert. Dismissing only counts here, so every state stays on the page."
    >
      <ul className={styles.states}>
        <State label={`Info, dismissed ${dismissals} times`} wide>
          <StatusMessage
            className={styles.fullWidth}
            variant="info"
            dismissLabel="Dismiss"
            onDismiss={() => setDismissals((count) => count + 1)}
          >
            Copied the coordinates.
          </StatusMessage>
        </State>
        <State label="Success" wide>
          <StatusMessage
            className={styles.fullWidth}
            variant="success"
            dismissLabel="Dismiss"
            onDismiss={keep}
          >
            Pin dropped at the map centre.
          </StatusMessage>
        </State>
        <State label={`Error, with an action, used ${retries} times`} wide>
          <StatusMessage
            className={styles.fullWidth}
            variant="error"
            dismissLabel="Dismiss"
            onDismiss={keep}
            action={{
              label: "Retry",
              onClick: () => setRetries((count) => count + 1),
            }}
          >
            Search is not responding.
          </StatusMessage>
        </State>
      </ul>
    </Demo>
  );
}

/** What {@link switchPart} sets the switch from. */
interface SwitchPartProps {
  readonly label: string;
  readonly description?: string;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly id: string;
  readonly onCheckedChange: (checked: boolean) => void;
}

/** The private switch as a leaf part. */
const switchPart: LeafPart<"switch", SwitchPartProps> = {
  element: "switch",
  className: `${switchStyles.row} ${styles.fullWidth}`,
  configure(control, props) {
    control.label = props.label;
    control.description = props.description;
    control.checked = props.checked;
    control.disabled = props.disabled;
    control.controlId = props.id;
    control.setChecked = props.onCheckedChange;
  },
};

/** What {@link sliderPart} sets the slider from. */
interface SliderPartProps {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly formatValue: (value: number) => string;
  readonly disabled: boolean;
  readonly direction: ReadingDirection;
  readonly id: string;
  readonly onValueChange: (value: number) => void;
}

/** The private slider as a leaf part. */
const sliderPart: LeafPart<"slider", SliderPartProps> = {
  element: "slider",
  className: `${slider.root} ${styles.fullWidth}`,
  configure(control, props) {
    control.label = props.label;
    control.min = props.min;
    control.max = props.max;
    control.step = props.step;
    control.value = props.value;
    control.formatValue = props.formatValue;
    control.disabled = props.disabled;
    control.direction = props.direction;
    control.controlId = props.id;
    control.setValue = props.onValueChange;
  },
};

/** What {@link segmentedPart} sets the segmented control from. */
interface SegmentedPartProps {
  readonly label: string;
  readonly options: SegmentedControlElement["options"];
  readonly value: string;
  readonly disabled: boolean;
  readonly direction: ReadingDirection;
  readonly onChoose: (value: string) => void;
}

/** The private segmented control as a leaf part. */
const segmentedPart: LeafPart<"segmented", SegmentedPartProps> = {
  element: "segmented",
  className: `${segmented.group} ${styles.fullWidth}`,
  configure(control, props) {
    control.label = props.label;
    control.options = props.options;
    control.value = props.value;
    control.disabled = props.disabled;
    control.direction = props.direction;
    control.choose = props.onChoose;
  },
};

/** The private switch, drawn as a leaf part. */
function SwitchState({
  label,
  description,
  checked,
  onCheckedChange,
  disabled = false,
}: {
  readonly label: string;
  readonly description?: string;
  readonly checked: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
  readonly disabled?: boolean;
}) {
  const id = useId();
  return (
    <Leaf
      part={switchPart}
      props={{ label, description, checked, disabled, id, onCheckedChange }}
    />
  );
}

function SwitchDemo() {
  const [example, setExample] = useState(false);
  const [zoom, setZoom] = useState(true);
  return (
    <Demo
      name="Switch"
      description="On is shown three ways: the thumb moves, the track fills and the thumb carries a tick."
    >
      <ul className={styles.states}>
        <State label="Off" wide>
          <SwitchState
            label="Example option"
            checked={example}
            onCheckedChange={setExample}
          />
        </State>
        <State label="On, with a description" wide>
          <SwitchState
            label="Show zoom buttons"
            description="Pinch and the plus and minus keys always work."
            checked={zoom}
            onCheckedChange={setZoom}
          />
        </State>
        <State label="Disabled, off" wide>
          <SwitchState
            label="Remember the view"
            checked={false}
            onCheckedChange={keep}
            disabled
          />
        </State>
        <State label="Disabled, on" wide>
          <SwitchState
            label="Use metric units"
            checked
            onCheckedChange={keep}
            disabled
          />
        </State>
      </ul>
    </Demo>
  );
}

/** Formats a percentage for the slider demos. */
function percent(value: number): string {
  return `${value}%`;
}

/** The private slider, drawn as a leaf part. */
function SliderState({
  label,
  min,
  max,
  step,
  value,
  onValueChange,
  formatValue,
  disabled = false,
}: {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly value: number;
  readonly onValueChange: (value: number) => void;
  readonly formatValue: (value: number) => string;
  readonly disabled?: boolean;
}) {
  const id = useId();
  const direction = useReadingDirection();
  return (
    <Leaf
      part={sliderPart}
      props={{
        label,
        min,
        max,
        step,
        value,
        formatValue,
        disabled,
        direction,
        id,
        onValueChange,
      }}
    />
  );
}

function SliderDemo() {
  const [opacity, setOpacity] = useState(60);
  return (
    <Demo
      name="Slider"
      description="A single-thumb slider with a visible label and value. Arrow keys, Home, End, Page Up and Page Down move it, and the value is announced as text."
    >
      <ul className={styles.states}>
        <State label="Default" wide>
          <SliderState
            label="Overlay opacity"
            min={0}
            max={100}
            step={5}
            value={opacity}
            onValueChange={setOpacity}
            formatValue={percent}
          />
        </State>
        <State label="Disabled" wide>
          <SliderState
            label="Label size"
            min={0}
            max={100}
            step={5}
            value={40}
            onValueChange={keep}
            formatValue={percent}
            disabled
          />
        </State>
      </ul>
    </Demo>
  );
}

/** The private segmented control, drawn as a leaf part. */
function SegmentedStates({
  label,
  options,
  value,
  onChoose,
  disabled = false,
}: {
  readonly label: string;
  readonly options: SegmentedControlElement["options"];
  readonly value: string;
  readonly onChoose: (value: string) => void;
  readonly disabled?: boolean;
}) {
  const direction = useReadingDirection();
  return (
    <Leaf
      part={segmentedPart}
      props={{ label, options, value, disabled, direction, onChoose }}
    />
  );
}

function SegmentedControlDemo() {
  const [units, setUnits] = useState("metric");
  return (
    <Demo
      name="SegmentedControl"
      description="One choice from a few, all shown at once. One tab stop; arrow keys move between options. The selection is filled and carries a check."
    >
      <ul className={styles.states}>
        <State label="Default" wide>
          <SegmentedStates
            label="Units"
            options={[
              { value: "metric", label: "Metric" },
              { value: "imperial", label: "Imperial" },
            ]}
            value={units}
            onChoose={setUnits}
          />
        </State>
        <State label="Disabled" wide>
          <SegmentedStates
            label="Distance units"
            options={[
              { value: "km", label: "Kilometres" },
              { value: "mi", label: "Miles" },
            ]}
            value="km"
            onChoose={keep}
            disabled
          />
        </State>
      </ul>
    </Demo>
  );
}

function VisuallyHiddenDemo() {
  return (
    <Demo
      name="VisuallyHidden"
      description="The one way to give screen readers text that is not shown. The line below reads 12.4 km on screen; a screen reader also hears that it is the distance along the measured line."
    >
      <p className={styles.figures}>
        12.4 km
        <VisuallyHidden> along the measured line</VisuallyHidden>
      </p>
    </Demo>
  );
}

/** Every primitive, in every state it has. */
export function ComponentStates() {
  return (
    <>
      <IconButtonDemo />
      <ButtonDemo />
      <StatusMessageDemo />
      <SwitchDemo />
      <SliderDemo />
      <SegmentedControlDemo />
      <VisuallyHiddenDemo />
    </>
  );
}
