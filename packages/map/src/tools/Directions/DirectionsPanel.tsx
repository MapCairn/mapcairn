// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type Bounds,
  type LatLng,
  MAX_DIRECTION_STOPS,
  type TravelMode,
  type UnitSystem,
} from "@mapcairn/core";
import {
  Bicycle,
  Car,
  CaretDown,
  CaretUp,
  Crosshair,
  Footprints,
  MapPin,
  Path,
  Trash,
  Warning,
  X,
} from "@phosphor-icons/react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import {
  useFormatMessage,
  useMessages,
  usePreferences,
  useSettings,
} from "../../services";
import { useAnyStandIn } from "../../services/standIns";
import { Button } from "../../ui/Button";
import { Icon } from "../../ui/Icon";
import { IconButton } from "../../ui/IconButton";
import { fillSlots, Isolate } from "../../ui/Isolate";
import { SegmentedControl } from "../../ui/SegmentedControl";
import { VisuallyHidden } from "../../ui/VisuallyHidden";
import * as styles from "./Directions.css";
import {
  areaButton,
  areaOptions,
  type ErrorContent,
  errorContent,
  loadingText,
  modeOptions,
  resultContent,
  routeBusy,
  type SlottedText,
  stopRows,
} from "./directionsContent";
import { PlaceSearch } from "./PlaceSearch";
import { resultShown, revealResult } from "./resultReveal";
import { removeStopKeepingFocus } from "./stopFocus";
import type { DirectionsOutcome, UseDirections } from "./useDirections";
import { useFreeCentre } from "./useFreeCentre";

const MODE_ICONS: Readonly<Record<TravelMode, typeof Car>> = {
  drive: Car,
  walk: Footprints,
  cycle: Bicycle,
};

/** Props for {@link DirectionsPanel}. */
export interface DirectionsPanelProps {
  /** The directions state and actions, from `useDirections`. */
  readonly directions: UseDirections;
  /** The dropped pin, offered as a stop, or null when there is none. */
  readonly pin: LatLng | null;
  /**
   * Returns the box to favour in the place search, usually the visible map.
   * Optional, and passed to {@link useSearch}, whose note on what a bias
   * sends applies.
   */
  readonly getBias?: () => Bounds | undefined;
  /**
   * What a request sends and to whom, shown under the buttons. Defaults to
   * the catalogue's `tools.directions.note`, which does not name the service.
   * A host names its routing service here.
   */
  readonly note?: ReactNode;
  /** The level of the group headings, one below the sheet's title. Defaults to 3. */
  readonly headingLevel?: 3 | 4;
}

function ResultCard({
  result,
  units,
}: {
  result: DirectionsOutcome;
  units: UnitSystem;
}) {
  const messages = useMessages();
  const format = useFormatMessage();
  const content = resultContent(messages, format, result, units);
  if (content.kind === "area") {
    return (
      <div className={styles.result} data-testid="directions-result">
        <p className={styles.figures} data-testid="directions-figures">
          <Slotted text={content.figures} />
        </p>
        <p>
          <Slotted text={content.reach} testIds={{ area: "directions-area" }} />
        </p>
      </div>
    );
  }
  return (
    <div className={styles.result} data-testid="directions-result">
      <p className={styles.figures} data-testid="directions-figures">
        <Slotted text={content.figures} />
      </p>
      <p className={styles.hint}>{content.summary}</p>
      {content.legs ? (
        <ol className={styles.legList} aria-label={content.legs.label}>
          {content.legs.items.map((leg, index) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: legs are positional.
              key={index}
              data-testid="directions-leg"
            >
              <Slotted text={leg} />
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

function ErrorStatus({
  error,
  onRetry,
}: {
  error: ErrorContent;
  onRetry: () => void;
}) {
  const { t } = useMessages();
  return (
    <div className={styles.group} data-testid="directions-error">
      <p className={styles.statusLine}>
        <Icon icon={Warning} className={styles.errorIcon} />
        <span>{error.message}</span>
      </p>
      {error.retryable ? (
        <div className={styles.actions}>
          <Button
            variant="secondary"
            data-testid="directions-retry"
            onClick={onRetry}
          >
            {t("tools.tryAgain", {})}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * A sentence with each of its figures in an isolate, so the figure keeps its
 * order inside right-to-left text. `testIds` names a slot's wrapper for the
 * specs that read it.
 */
function Slotted({
  text,
  testIds = {},
}: {
  text: SlottedText;
  testIds?: Readonly<Record<string, string>>;
}) {
  const slots: Record<string, ReactNode> = {};
  for (const [name, value] of Object.entries(text.slots)) {
    const isolated = <Isolate>{value}</Isolate>;
    const testId = testIds[name];
    slots[name] = testId ? (
      <span data-testid={testId}>{isolated}</span>
    ) : (
      isolated
    );
  }
  return <>{fillSlots(text.template, slots)}</>;
}

/**
 * The directions tool's panel, for the sheet or side panel: the stops (added
 * by tapping the map, at the map centre, from a place search or from the
 * dropped pin, and reordered or removed with buttons), the way of travelling,
 * "Get route", the travel time areas and the result.
 *
 * @remarks Every action a pointer can do has a button: adding a stop at the
 *   map centre stands in for a tap on the map, and Move up, Move down and
 *   Remove stand in for any drag. "Add stop at map centre" uses the middle of
 *   the part of the map the panel leaves free, which is where the crosshair is
 *   drawn. Results and failures are announced by the directions session
 *   that `useDirections` reads, so the panel's own text carries no live
 *   region. A request is sent only when a
 *   button asks for it, and the note under them says what goes where.
 */
export function DirectionsPanel({
  directions,
  pin,
  getBias,
  note,
  headingLevel = 3,
}: DirectionsPanelProps) {
  const { settings } = useSettings();
  const format = useFormatMessage();
  const messages = useMessages();
  const { t } = messages;
  const { reducedMotion } = usePreferences();
  const hasPlaceSearch = !useAnyStandIn("search");
  const centre = useFreeCentre();
  const stopsHeading = useRef<HTMLHeadingElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const Heading = `h${headingLevel}` as const;
  const stopsId = useId();
  const routeId = useId();
  const areaId = useId();
  const { state, stops, mode } = directions;
  const busy = state.status === "loading";
  const full = !directions.canAddStop;
  const needsTwo = stops.length < 2;
  const rows = stopRows(messages, stops);

  const shown = resultShown(state);
  useEffect(() => {
    if (shown) {
      revealResult(resultRef.current, reducedMotion);
    }
  }, [shown, reducedMotion]);

  const addAtCentre = () => {
    const position = centre.position();
    if (position) {
      directions.addStop(position);
    }
  };

  const remove = (id: string) => {
    removeStopKeepingFocus(directions.removeStop, id, stopsHeading.current);
  };

  return (
    <div className={styles.panel} data-testid="directions-panel">
      <section className={styles.group} aria-labelledby={stopsId}>
        <Heading
          id={stopsId}
          ref={stopsHeading}
          tabIndex={-1}
          className={styles.groupHeading}
        >
          {t("tools.directions.stops", {})}
        </Heading>
        <p className={styles.hint}>{t("tools.directions.stopsHint", {})}</p>
        {stops.length > 0 ? (
          <ol className={styles.stopList} data-testid="directions-stops">
            {rows.map((row) => (
              <li
                key={row.id}
                className={styles.stopRow}
                data-testid="directions-stop-row"
              >
                <span className={styles.badge} aria-hidden="true">
                  {row.letter}
                </span>
                <span className={styles.stopName}>
                  <VisuallyHidden>{row.prefix} </VisuallyHidden>
                  <Isolate figure={row.name.figure}>{row.name.text}</Isolate>
                </span>
                <span className={styles.stopActions}>
                  <IconButton
                    label={row.moveUp.label}
                    icon={CaretUp}
                    size="compact"
                    disabled={row.moveUp.disabled}
                    onClick={() => directions.moveStop(row.id, -1)}
                  />
                  <IconButton
                    label={row.moveDown.label}
                    icon={CaretDown}
                    size="compact"
                    disabled={row.moveDown.disabled}
                    onClick={() => directions.moveStop(row.id, 1)}
                  />
                  <IconButton
                    label={row.remove.label}
                    icon={X}
                    size="compact"
                    data-testid="directions-remove"
                    onClick={() => remove(row.id)}
                  />
                </span>
              </li>
            ))}
          </ol>
        ) : null}
        <div className={styles.actions}>
          <Button
            variant="secondary"
            icon={Crosshair}
            disabled={full}
            data-testid="directions-add-centre"
            onClick={addAtCentre}
          >
            {t("tools.directions.addAtCentre", {})}
          </Button>
          {pin ? (
            <Button
              variant="secondary"
              icon={MapPin}
              disabled={full}
              data-testid="directions-add-pin"
              onClick={() =>
                directions.addStop(pin, t("tools.directions.droppedPin", {}))
              }
            >
              {t("tools.directions.addPin", {})}
            </Button>
          ) : null}
        </div>
        {full ? (
          <p className={styles.hint}>
            {t("tools.directions.full", { max: MAX_DIRECTION_STOPS })}
          </p>
        ) : null}
      </section>

      <section className={styles.group} aria-labelledby={routeId}>
        {/* The controls name themselves, and the room matters on a half-height sheet. */}
        <VisuallyHidden as={Heading} id={routeId}>
          {t("tools.directions.route", {})}
        </VisuallyHidden>
        <SegmentedControl
          label={t("tools.directions.travelMode", {})}
          options={modeOptions(format).map(({ value, label }) => ({
            value,
            label,
            icon: <Icon icon={MODE_ICONS[value]} />,
          }))}
          value={mode}
          onValueChange={(next) => directions.setMode(next as TravelMode)}
          data-testid="directions-mode"
        />
        <div className={styles.actions}>
          <Button
            icon={Path}
            disabled={needsTwo}
            busy={routeBusy(state)}
            data-testid="directions-get-route"
            onClick={directions.requestRoute}
          >
            {t("tools.directions.getRoute", {})}
          </Button>
          {busy ? (
            <Button
              variant="quiet"
              data-testid="directions-cancel"
              onClick={directions.cancel}
            >
              {t("tools.directions.cancel", {})}
            </Button>
          ) : null}
        </div>
        {needsTwo ? (
          <p className={styles.hint}>{t("tools.directions.needTwo", {})}</p>
        ) : null}
      </section>

      {hasPlaceSearch ? (
        <PlaceSearch
          directions={directions}
          getBias={getBias}
          headingLevel={headingLevel}
        />
      ) : null}

      <section className={styles.group} aria-labelledby={areaId}>
        <Heading id={areaId} className={styles.groupHeading}>
          {t("tools.directions.areaHeading", {})}
        </Heading>
        <p className={styles.hint}>{t("tools.directions.areaHint", {})}</p>
        <div className={styles.actions} data-testid="directions-area-actions">
          {areaOptions(messages).map(({ minutes, label, description }) => {
            const { busy: working, pressed } = areaButton(state, minutes);
            return (
              <Button
                key={minutes}
                variant="secondary"
                disabled={stops.length < 1}
                busy={working}
                aria-pressed={pressed}
                aria-label={description}
                data-testid={`directions-area-${minutes}`}
                onClick={() => directions.requestArea(minutes)}
              >
                {label}
              </Button>
            );
          })}
        </div>
        <p className={styles.hint} data-testid="directions-note">
          {note ?? t("tools.directions.note", {})}
        </p>
      </section>

      <div ref={resultRef} data-testid="directions-status">
        {state.status === "loading" ? (
          <p className={styles.hint} data-testid="directions-loading">
            {loadingText(messages, state.request)}
          </p>
        ) : null}
        {state.status === "error" ? (
          <ErrorStatus
            error={errorContent(format, state.kind, state.request)}
            onRetry={directions.retry}
          />
        ) : null}
        {state.status === "done" ? (
          <ResultCard result={state.result} units={settings.units} />
        ) : null}
      </div>

      {stops.length > 0 ? (
        <div className={styles.actions}>
          <Button
            variant="quiet"
            icon={Trash}
            data-testid="directions-clear"
            onClick={directions.clear}
          >
            {t("tools.directions.clear", {})}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
