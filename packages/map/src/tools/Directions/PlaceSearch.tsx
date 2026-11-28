// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Bounds } from "@mapcairn/core";
import { MagnifyingGlass, Warning } from "@phosphor-icons/react";
import { type SyntheticEvent, useId } from "react";
import { useMessages } from "../../services";
import { Button } from "../../ui/Button";
import { Icon } from "../../ui/Icon";
import { MIN_SEARCH_LENGTH, useSearch } from "../SearchPill/useSearch";
import * as styles from "./Directions.css";
import type { UseDirections } from "./useDirections";

interface PlaceSearchProps {
  readonly directions: UseDirections;
  readonly getBias: (() => Bounds | undefined) | undefined;
  /** The level of the group's heading. */
  readonly headingLevel: 3 | 4;
}

/**
 * The directions panel's search for a place, which adds a stop only when a
 * result is chosen.
 */
export function PlaceSearch({
  directions,
  getBias,
  headingLevel,
}: PlaceSearchProps) {
  const { t } = useMessages();
  const search = useSearch({ getBias });
  const Heading = `h${headingLevel}` as const;
  const headingId = useId();
  const full = !directions.canAddStop;

  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    search.submit();
  };

  const results = search.state.status === "results" ? search.state.results : [];

  return (
    <section className={styles.group} aria-labelledby={headingId}>
      <Heading id={headingId} className={styles.groupHeading}>
        {t("tools.directions.searchHeading", {})}
      </Heading>
      <form
        aria-label={t("tools.directions.searchForm", {})}
        className={styles.group}
        onSubmit={submit}
      >
        <div className={styles.searchRow}>
          <input
            className={styles.searchInput}
            type="text"
            aria-label={t("tools.directions.searchInput", {})}
            placeholder={t("tools.directions.searchPlaceholder", {})}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            value={search.query}
            data-testid="directions-search-input"
            onChange={(event) => search.setQuery(event.target.value)}
          />
          <Button
            variant="secondary"
            type="submit"
            icon={MagnifyingGlass}
            disabled={search.query.trim().length < MIN_SEARCH_LENGTH || full}
            busy={search.state.status === "loading"}
            data-testid="directions-search-submit"
          >
            {t("tools.search.label", {})}
          </Button>
        </div>
        {search.state.status === "empty" ? (
          <p className={styles.hint}>{t("tools.search.nothingMatched", {})}</p>
        ) : null}
        {search.state.status === "error" ? (
          <p className={styles.statusLine}>
            <Icon icon={Warning} className={styles.errorIcon} />
            <span>{t("tools.search.unavailable", {})}</span>
            <Button variant="quiet" onClick={search.retry}>
              {t("tools.search.retry", {})}
            </Button>
          </p>
        ) : null}
        {results.length > 0 ? (
          <ul
            className={styles.resultList}
            aria-label={t("tools.directions.placesFound", {})}
            data-testid="directions-search-results"
          >
            {results.map((place) => (
              <li key={place.id}>
                <Button
                  variant="quiet"
                  data-testid="directions-search-result"
                  disabled={full}
                  onClick={() => {
                    directions.addStop(place.centre, place.label);
                    search.clear();
                  }}
                >
                  {t("tools.directions.addPlace", {
                    place: place.secondaryLabel
                      ? t("common.commaJoined", {
                          first: place.label,
                          second: place.secondaryLabel,
                        })
                      : place.label,
                  })}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </form>
    </section>
  );
}
