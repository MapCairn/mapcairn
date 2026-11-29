// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  ArrowClockwise,
  ArrowUUpLeft,
  CaretRight,
  Copy,
  Crosshair,
  GpsFix,
  Info,
  MagnifyingGlass,
  MapPin,
  Minus,
  NavigationArrow,
  Plus,
  Ruler,
  Stack,
  Trash,
  X,
} from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";
import {
  Button,
  Chip,
  ControlGroup,
  EmptyState,
  Icon,
  IconButton,
  ListRow,
  SegmentedControl,
  Slider,
  StatusMessage,
  Surface,
  Switch,
  VisuallyHidden,
} from "../../src/ui";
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

function IconButtonDemo() {
  const [measuring, setMeasuring] = useState(true);
  return (
    <Demo
      name="IconButton"
      description="Named for its action, 48px square or 44px when compact. Pressed adds a tint and a bar, so it never relies on colour."
    >
      <ul className={styles.states}>
        <State label="Default">
          <IconButton label="Copy coordinates" icon={Copy} />
        </State>
        <State label="Pressed (toggles)">
          <IconButton
            label="Measure"
            icon={Ruler}
            pressed={measuring}
            onClick={() => setMeasuring((value) => !value)}
          />
        </State>
        <State label="Expanded">
          <IconButton label="Map credits" icon={Info} expanded />
        </State>
        <State label="Busy">
          <IconButton label="Locate me" icon={GpsFix} busy />
        </State>
        <State label="Disabled">
          <IconButton
            label="Undo last point"
            icon={ArrowUUpLeft}
            mirrorInRtl
            disabled
          />
        </State>
        <State label="Compact">
          <IconButton label="Close" icon={X} size="compact" />
        </State>
      </ul>
    </Demo>
  );
}

function ControlGroupDemo() {
  return (
    <Demo
      name="ControlGroup"
      description="Icon buttons stacked on one floating surface. A plain group, so it adds no arrow-key behaviour."
    >
      <ul className={styles.states}>
        <State label="Zoom">
          <ControlGroup label="Zoom">
            <IconButton label="Zoom in" icon={Plus} />
            <IconButton label="Zoom out" icon={Minus} />
          </ControlGroup>
        </State>
        <State label="Map tools, one pressed">
          <ControlGroup label="Map tools">
            <IconButton label="Map options" icon={Stack} />
            <IconButton label="Show the centre" icon={Crosshair} pressed />
            <IconButton label="Reset north" icon={NavigationArrow} />
          </ControlGroup>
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
          <Button icon={MapPin}>Drop pin</Button>
        </State>
        <State label="Secondary">
          <Button variant="secondary" icon={Copy}>
            Copy link
          </Button>
        </State>
        <State label="Quiet">
          <Button variant="quiet" icon={Trash}>
            Clear
          </Button>
        </State>
        <State label="Busy">
          <Button busy>Searching</Button>
        </State>
        <State label="Disabled">
          <Button disabled icon={Trash}>
            Delete pin
          </Button>
        </State>
      </ul>
    </Demo>
  );
}

function ChipDemo() {
  const [satellite, setSatellite] = useState(false);
  const [streets, setStreets] = useState(true);
  return (
    <Demo
      name="Chip"
      description="With an action it is a toggle button with aria-pressed and a check when on; without one it is a label."
    >
      <ul className={styles.states}>
        <State label="Label">
          <Chip>Vector</Chip>
        </State>
        <State label="Label with icon">
          <Chip icon={Stack}>Raster</Chip>
        </State>
        <State label="Toggle, off">
          <Chip
            selected={satellite}
            onClick={() => setSatellite((value) => !value)}
          >
            Satellite
          </Chip>
        </State>
        <State label="Toggle, on">
          <Chip
            selected={streets}
            onClick={() => setStreets((value) => !value)}
          >
            Streets
          </Chip>
        </State>
      </ul>
    </Demo>
  );
}

function ListRowDemo() {
  const [chosen, setChosen] = useState("positron");
  return (
    <Demo
      name="ListRow"
      description="With an action the whole row is one button; the current choice has a check and aria-current."
    >
      <ul className={styles.list}>
        <ListRow
          icon={MapPin}
          label="Cape Town"
          secondary="Western Cape, South Africa"
        />
        <ListRow
          icon={Ruler}
          label="Measured distance"
          trailing={<span className={styles.figures}>12.4 km</span>}
        />
        <ListRow
          label="Positron"
          secondary="Light vector basemap"
          selected={chosen === "positron"}
          onClick={() => setChosen("positron")}
        />
        <ListRow
          label="Liberty"
          secondary="Colourful vector basemap"
          selected={chosen === "liberty"}
          trailing={<Icon icon={CaretRight} mirrorInRtl />}
          onClick={() => setChosen("liberty")}
        />
      </ul>
    </Demo>
  );
}

function EmptyStateDemo() {
  return (
    <Demo
      name="EmptyState"
      description="An icon, a real heading, an explanation and an optional next step."
    >
      <EmptyState
        icon={MagnifyingGlass}
        heading="No places found"
        headingLevel={4}
        action={
          <Button variant="secondary" icon={ArrowClockwise}>
            Try again
          </Button>
        }
      >
        Check the spelling, or try a nearby town.
      </EmptyState>
    </Demo>
  );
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
            onDismiss={() => setDismissals((count) => count + 1)}
          >
            Copied the coordinates.
          </StatusMessage>
        </State>
        <State label="Success" wide>
          <StatusMessage
            className={styles.fullWidth}
            variant="success"
            onDismiss={keep}
          >
            Pin dropped at the map centre.
          </StatusMessage>
        </State>
        <State label={`Error, with an action, used ${retries} times`} wide>
          <StatusMessage
            className={styles.fullWidth}
            variant="error"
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
          <Switch
            className={styles.fullWidth}
            label="Example option"
            checked={example}
            onCheckedChange={setExample}
          />
        </State>
        <State label="On, with a description" wide>
          <Switch
            className={styles.fullWidth}
            label="Show zoom buttons"
            description="Pinch and the plus and minus keys always work."
            checked={zoom}
            onCheckedChange={setZoom}
          />
        </State>
        <State label="Disabled, off" wide>
          <Switch
            className={styles.fullWidth}
            label="Remember the view"
            checked={false}
            onCheckedChange={keep}
            disabled
          />
        </State>
        <State label="Disabled, on" wide>
          <Switch
            className={styles.fullWidth}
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

function SliderDemo() {
  const [opacity, setOpacity] = useState(60);
  return (
    <Demo
      name="Slider"
      description="A single-thumb slider with a visible label and value. Arrow keys, Home, End, Page Up and Page Down move it, and the value is announced as text."
    >
      <ul className={styles.states}>
        <State label="Default" wide>
          <Slider
            className={styles.fullWidth}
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
          <Slider
            className={styles.fullWidth}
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

function SegmentedControlDemo() {
  const [units, setUnits] = useState("metric");
  return (
    <Demo
      name="SegmentedControl"
      description="One choice from a few, all shown at once. One tab stop; arrow keys move between options. The selection is filled and carries a check."
    >
      <ul className={styles.states}>
        <State label="Default" wide>
          <SegmentedControl
            className={styles.fullWidth}
            label="Units"
            options={[
              { value: "metric", label: "Metric" },
              { value: "imperial", label: "Imperial" },
            ]}
            value={units}
            onValueChange={setUnits}
          />
        </State>
        <State label="Disabled" wide>
          <SegmentedControl
            className={styles.fullWidth}
            label="Distance units"
            options={[
              { value: "km", label: "Kilometres" },
              { value: "mi", label: "Miles" },
            ]}
            value="km"
            onValueChange={keep}
            disabled
          />
        </State>
      </ul>
    </Demo>
  );
}

function SurfaceDemo() {
  return (
    <Demo
      name="Surface"
      description="The translucent, blurred surface every floating control sits on. Floating has the floating shadow, raised uses the raised colour, flat has neither."
    >
      <ul className={styles.states}>
        <State label="Floating, control radius">
          <Surface variant="floating" radius="control">
            <p className={styles.surfaceSample}>Floating</p>
          </Surface>
        </State>
        <State label="Raised, pill radius">
          <Surface variant="raised" radius="pill">
            <p className={styles.surfaceSample}>Raised</p>
          </Surface>
        </State>
        <State label="Flat, sheet radius">
          <Surface variant="flat" radius="sheet">
            <p className={styles.surfaceSample}>Flat</p>
          </Surface>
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
      <ControlGroupDemo />
      <ButtonDemo />
      <ChipDemo />
      <ListRowDemo />
      <EmptyStateDemo />
      <StatusMessageDemo />
      <SwitchDemo />
      <SliderDemo />
      <SegmentedControlDemo />
      <SurfaceDemo />
      <VisuallyHiddenDemo />
    </>
  );
}
