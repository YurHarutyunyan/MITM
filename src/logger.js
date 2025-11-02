import winston from 'winston';
import chalk from 'chalk';

/**
 * Logger configuration for MITM Proxy
 */
export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.printf(({ timestamp, level, message }) => {
      const colorize = (level, msg) => {
        switch (level) {
          case 'error':
            return chalk.red(msg);
          case 'warn':
            return chalk.yellow(msg);
          case 'info':
            return chalk.blue(msg);
          case 'debug':
            return chalk.gray(msg);
          default:
            return msg;
        }
      };
      return `${chalk.gray(timestamp)} ${colorize(level, level.toUpperCase())} ${message}`;
    })
  ),
  transports: [
    new winston.transports.Console()
  ]
});

export default logger;

