import { pino } from 'pino';
import { PinoPretty } from 'pino-pretty';
import { config } from './config';
import { formatMessage } from './log-format';

export const logger =
  config.NODE_ENV === 'development'
    ? pino(
        { level: config.LOG_LEVEL },
        PinoPretty({
          colorize: true,
          customColors: 'info:green,warn:yellow,error:red,fatal:bgRed,message:reset',
          translateTime: 'SYS:HH:MM:ss',
          ignore: 'pid,hostname,req,res,responseTime,errorCode,color',
          messageFormat: formatMessage,
          sync: true,
        }),
      )
    : pino({ level: config.LOG_LEVEL });
