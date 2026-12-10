// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * The body of `/health`, the liveness answer for an uptime monitor: no
 * version, no build detail. The reference host answers it from code and the
 * documentation and Storybook sites serve it as a static `health` file, so
 * this is the one place the text is written.
 */
export const HEALTH_BODY = '{"status":"ok"}\n';
