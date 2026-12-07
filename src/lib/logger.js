// 'sv-SE' menghasilkan format YYYY-MM-DD HH:mm:ss.
const timeFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Jakarta',
  dateStyle: 'short',
  timeStyle: 'medium',
});

function write(stream, level, message, error) {
  let line = `[${timeFormat.format(new Date())}] [${level}] ${message}`;
  if (error !== undefined) line += `\n${error?.stack ?? error}`;
  stream(line);
}

module.exports = {
  info: (message) => write(console.log, 'INFO', message),
  warn: (message, error) => write(console.warn, 'WARN', message, error),
  error: (message, error) => write(console.error, 'ERROR', message, error),
  debug: (message) => {
    if (process.env.NODE_ENV !== 'production') write(console.log, 'DEBUG', message);
  },
};
