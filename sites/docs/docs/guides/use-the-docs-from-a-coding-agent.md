---

title: Use the documentation from a coding agent
sidebar_label: From a coding agent
description: Connect a coding agent to the documentation's read-only MCP server at docs.mapcairn.com/mcp, with its three tools, its limits and what is logged.
---

# Use the documentation from a coding agent

The documentation site runs a read-only MCP (Model Context Protocol) server, so a coding agent can search these pages, read one as Markdown and list them, instead of reading every page into its context.

The server's address is `https://docs.mapcairn.com/mcp`, over the Streamable HTTP transport. It needs no account, key or sign-in.

## Add it to your agent

In Claude Code:

```bash
claude mcp add --transport http mapcairn-docs https://docs.mapcairn.com/mcp
```

In VS Code, in `.vscode/mcp.json`:

```json
{
  "servers": {
    "mapcairn-docs": {
      "type": "http",
      "url": "https://docs.mapcairn.com/mcp"
    }
  }
}
```

In Cursor, in `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "mapcairn-docs": {
      "url": "https://docs.mapcairn.com/mcp"
    }
  }
}
```

Any other client that speaks Streamable HTTP takes the same address. The server answers the current revision of the protocol, `2026-07-28`, and the earlier revisions from `2024-10-07` to `2025-11-25`.

## The tools

| Tool          | Input                                                                 | Returns                                                                                                                      |
| ------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `search_docs` | `query`, 1 to 200 characters; `limit`, 1 to 20 results, 8 if left out | JSON: for each section found, the page's `title` and `path`, the section's `heading` and `anchor`, its `url` and a `snippet` |
| `read_page`   | `path`, a page's path as `list_pages` or `search_docs` give it        | The page as Markdown, the same text as its Markdown copy                                                                     |
| `list_pages`  | None                                                                  | JSON: the `title`, `path` and `description` of each page `llms.txt` lists, in the order of the sidebar                       |

`search_docs` searches every page, the API reference included. A section matches when every word of the query is in its heading, its page's title or its text; a section whose heading is the query comes first, then a heading match counts for more than a title match, and a title match for more than one in the text. When no section has every word, the sections with some of them are given.

`list_pages` follows `llms.txt`: it lists the API reference's front page and each package's page, not a page for every export. Find an export with `search_docs`, or read its package's page, which links every member.

`read_page` takes only the path of a page of the site; any other path is refused without anything being read. A page longer than 40,000 characters is cut at the end of a line, and the answer ends with a note that it was cut and the address of the whole page.

## What the server does

- It reads only the site's own built files: an index written when the site is built, from the same pages as `llms.txt`, and the Markdown copies of the pages. It makes no request to another server and runs no search service.
- It stores nothing, sets no cookie and keeps nothing from one request for the next: each request is answered by a new server, and the only thing held in memory between requests is the index of the site's files. The answer is marked `Cache-Control: no-store`.
- It answers `POST` only. A `GET` is answered with `405 Method Not Allowed`, because the server is stateless and opens no stream.
- It refuses a request a web page on another site sends through a visitor's browser: a request whose `Origin` header is not `https://docs.mapcairn.com` is answered with `403`, and the answers carry no `Access-Control-Allow-Origin` header. Command-line agents and editors send no `Origin`, so they are not affected.
- It refuses a request body over 8 KiB with `413`, and a body that is not JSON with a JSON-RPC parse error.

## What is logged

The server writes no log line of its own, so the text of a search and the path of a page you read are not logged. Both travel in the request body.

The Worker that serves the site keeps Cloudflare's own logs and traces of each request to `/mcp` (its observability settings are in `sites/docs/cloudflare.config.ts` in the repository). Cloudflare's [invocation logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/#invocation-logs) record the method, the address, the request headers (which include your IP address and user agent), some of Cloudflare's request properties, such as the country, and the response status, and they never record a request or response body. Its [traces](https://developers.cloudflare.com/workers/observability/traces/spans-and-attributes/) record the address, the user agent and the sizes of the bodies. Cloudflare [keeps logs and traces for seven days](https://developers.cloudflare.com/observability/pricing/) by default.

A request for a page of the site, rather than for `/mcp`, runs no code and is not in those logs. The site's pages use cookieless page-view analytics, as the [privacy policy](https://mapcairn.com/privacy) describes; the MCP server adds none.

## Limits

The server sets no rate limit of its own. Cloudflare's [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) apply to it as to any Worker.

The same text is also published as files, with no server involved: see [Machine-readable data](machine-readable-data.md) for `llms.txt`, the Markdown copies and the JSON files.
