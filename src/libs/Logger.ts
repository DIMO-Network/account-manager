import type { DestinationStream } from 'pino';
import logtail from '@logtail/pino';
import pino from 'pino';
import pretty from 'pino-pretty';
import { Env } from './Env';

// @logtail/pino 0.6 requires an endpoint. Better Stack shows each source's own
// ingesting host on its Configure page (a bare host is fine: the library adds
// https://). With LOGTAIL_ENDPOINT unset or empty, logs go to the shared host that
// 0.5 used by default, as before.
const LOGTAIL_DEFAULT_ENDPOINT = 'https://in.logs.betterstack.com';

let stream: DestinationStream;

if (Env.LOGTAIL_SOURCE_TOKEN) {
  stream = pino.multistream([
    await logtail({
      sourceToken: Env.LOGTAIL_SOURCE_TOKEN,
      options: {
        endpoint: Env.LOGTAIL_ENDPOINT || LOGTAIL_DEFAULT_ENDPOINT,
        sendLogsToBetterStack: true,
      },
    }),
    {
      stream: pretty(), // Prints logs to the console
    },
  ]);
} else {
  stream = pretty({
    colorize: true,
  });
}

export const logger = pino({ base: undefined }, stream);
