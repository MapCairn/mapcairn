---

title: Use the docs from your coding agent
sidebar_label: From your coding agent
description: Connect a coding agent to the documentation's read-only MCP server at docs.mapcairn.org/mcp, so it can search the guides, read a page and read an API member.
---

# Use the docs from your coding agent

```text
https://docs.mapcairn.org/mcp
```

That address is a read-only MCP (Model Context Protocol) server for these pages, over the Streamable HTTP transport. Connect your coding agent to it and the agent can:

- search the guides and the API reference;
- read a page as Markdown;
- read an API member, such as `/api/core/BASEMAPS/`, by the path a search gives.

It cannot change anything: the server is read-only, has no write tool, needs no account, key or sign-in, and does no tracking. What Cloudflare logs for the server, and for a request for a page, is below, and the site's [privacy policy](https://mapcairn.com/privacy) covers the rest.

## Read a page as Markdown

You do not need the server to give an agent a page. Every documentation page has a Markdown copy, and there are three ways to reach it:

- **The link.** Each page has a "View as Markdown" link above its text. It opens the page's copy, which is the page's address without its trailing slash and with `.md` on the end: `/tasks/choose-a-basemap/` has its copy at `/tasks/choose-a-basemap.md`.
- **The footer.** The "LLMs" link in the footer of every page opens [`/llms.txt`](https://docs.mapcairn.org/llms.txt), the index of the Markdown copies, which also names this server.
- **The `Accept` header.** A request for a page's address with `Accept: text/markdown` is answered with the page's Markdown copy instead of the HTML, and a request without it gets the HTML. Both answers carry `Vary: Accept`, so a cache keeps them apart. The HTML answer also carries a `Link` header that names the copy (`rel="alternate"`, `type="text/markdown"`), and each page's head has the same link.

```bash
curl -H "Accept: text/markdown" https://docs.mapcairn.org/tasks/choose-a-basemap/
```

`robots.txt` names the index in a comment, so a crawler that reads it finds the copies too.

## Add it to your agent

Each snippet names the server `mapcairn-docs`; any name works.

**Claude Code**, for the current project:

```bash
claude mcp add --transport http mapcairn-docs https://docs.mapcairn.org/mcp
```

Add `--scope user` to have it in every project.

**Cursor**, in `.cursor/mcp.json` in the project, or `~/.cursor/mcp.json` for every project:

```json
{
  "mcpServers": {
    "mapcairn-docs": {
      "url": "https://docs.mapcairn.org/mcp"
    }
  }
}
```

**VS Code** (Copilot), in `.mcp.json` at the workspace root, or `~/.copilot/mcp-config.json` for every workspace:

```json
{
  "mcpServers": {
    "mapcairn-docs": {
      "type": "http",
      "url": "https://docs.mapcairn.org/mcp"
    }
  }
}
```

**Codex CLI**:

```bash
codex mcp add mapcairn-docs --url https://docs.mapcairn.org/mcp
```

Or by hand, in `~/.codex/config.toml`:

```toml
[mcp_servers.mapcairn-docs]
url = "https://docs.mapcairn.org/mcp"
```

**Any other client**: most read a JSON file of this shape. Keep `"type": "http"`, because some clients (Claude Code among them) read an entry without a `type` as a local command.

```json
{
  "mcpServers": {
    "mapcairn-docs": {
      "type": "http",
      "url": "https://docs.mapcairn.org/mcp"
    }
  }
}
```

The server answers the current revision of the protocol, `2026-07-28`, and the earlier revisions from `2024-10-07` to `2025-11-25`. To check the connection, ask your agent to search the MapCairn docs for "theming".

## The tools

| Tool          | Input                                                                 | Returns                                                                                                                      |
| ------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `search_docs` | `query`, 1 to 200 characters; `limit`, 1 to 20 results, 8 if left out | JSON: for each section found, the page's `title` and `path`, the section's `heading` and `anchor`, its `url` and a `snippet` |
| `read_page`   | `path`, a page's path as `list_pages` or `search_docs` give it        | The page as Markdown, the same text as its Markdown copy                                                                     |
| `list_pages`  | None                                                                  | JSON: the `title`, `path` and `description` of each page `llms.txt` lists, in the order of the sidebar                       |

`search_docs` searches every page, the API reference included. A section matches when every word of the query is in its heading, its page's title or the first 300 characters of its text; a section whose heading is the query comes first, then a heading match counts for more than a title match, and a title match for more than one in the text. When no section has every word, the sections with some of them are given. A search looks for the first 16 different words of the query and leaves out the rest.

`list_pages` follows `llms.txt`: it lists the API reference's front page and each package's page, not a page for every export. Find an export with `search_docs`, or read its package's page, which links every member.

`read_page` takes only the path of a page of the site; any other path is refused without anything being read. A page longer than 40,000 characters is cut at the end of a line, and the answer ends with a note that it was cut and the address of the whole page.

## What the server does

- It reads only the site's own built files: an index written when the site is built, from the same pages as `llms.txt`, and the Markdown copies of the pages. It makes no request to another server and runs no search service.
- It stores nothing, sets no cookie and keeps nothing from one request for the next: each request is answered by a new server, and the only thing held in memory between requests is the index of the site's files. The answer is marked `Cache-Control: no-store`.
- It answers `POST` only. A `GET` is answered with `405 Method Not Allowed`, because the server is stateless and opens no stream.
- It refuses a request a web page on another site sends through a visitor's browser: a request whose `Origin` header is not `https://docs.mapcairn.org` is answered with `403`, and the answers carry no `Access-Control-Allow-Origin` header. Command-line agents and editors send no `Origin`, so they are not affected.
- It refuses a request body over 8 KiB with `413`, a body that is not JSON with a JSON-RPC parse error, and a batch of several JSON-RPC messages in one body with `400`: each body is one request.
- When a tool fails, it answers "The documentation is not available right now." and nothing more, and anything else that goes wrong gets a JSON-RPC internal error with no detail.

## What is logged

The server writes no log line of its own, so the text of a search and the path of a page you read are not logged. Both travel in the request body.

The Worker that serves the site keeps Cloudflare's own log of each request it runs, which are the requests to `/mcp` and to a page's address, and a trace of one request in ten (its observability settings are in `sites/docs/cloudflare.config.ts` in the repository). Cloudflare's [invocation logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/#invocation-logs) record the method, the address, the request headers (which include your IP address and user agent), some of Cloudflare's request properties, such as the country, and the response status, and they never record a request or response body. Its [traces](https://developers.cloudflare.com/workers/observability/traces/spans-and-attributes/) record the address, the user agent and the sizes of the bodies. Cloudflare [keeps logs and traces for seven days](https://developers.cloudflare.com/observability/pricing/) by default.

A request for a page's address runs the Worker because it chooses between the page and its Markdown copy by the `Accept` header, so what that paragraph says holds for it too. The Worker reads only the path and that header: it keeps nothing and sets no cookie. A request for a file (a script, a stylesheet, an image, a Markdown copy fetched by its `.md` address, `/llms.txt` or a JSON file) runs no code and is not in those logs. The site's pages use cookieless page-view analytics, as the [privacy policy](https://mapcairn.com/privacy) describes; the MCP server adds none.

## Limits

Each body holds one request. The server sets no rate limit of its own; Cloudflare's [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) apply to it as to any Worker.

The same text is also published as files, with no server involved: see [Machine-readable data](machine-readable-data.md) for `llms.txt`, the Markdown copies and the JSON files. [Read a page as Markdown](#read-a-page-as-markdown) says how to reach them without the server.
