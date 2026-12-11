// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LeafPart } from "../../lit/leafPart";
import { elementHost } from "./SearchPill.css";
import type { SearchPillProps } from "./searchPillProps";

/** What {@link searchPillPart} sets its element from: the pill's props, less the focus targets, which only the chrome element reads. */
export type SearchPillPartProps = Omit<SearchPillProps, "focus">;

/** The search pill as a part: the pill element, set from {@link SearchPillPartProps}. */
export const searchPillPart: LeafPart<"search", SearchPillPartProps> = {
  element: "search",
  className: elementHost,
  configure(pill, props) {
    pill.content = props.content;
    pill.searchProvider = props.searchProvider;
    pill.online = props.online;
    pill.suggestionProvider = props.suggestionProvider;
    pill.messages = props.messages;
    pill.announce = props.announce;
    pill.getBias = props.getBias;
    pill.onSelect = props.onSelect;
    pill.onClear = props.onClear;
    pill.onRequestTaken = props.onRequestTaken;
    pill.request = props.request ?? null;
    pill.onFocus = props.onFocus;
    pill.onBlur = props.onBlur;
    pill.commands = props.commands;
  },
};
