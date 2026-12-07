// Satu antrean untuk semua DM bot: jeda berlaku juga antar /ajak yang jalan bersamaan
// dan antar pengingat, supaya tidak dianggap spam oleh Discord.
const { setTimeout: sleep } = require('node:timers/promises');

const settings = { delayMs: 1000 };
let tail = Promise.resolve();

function queueDm(send) {
  const result = tail.then(send);
  tail = result.catch(() => {}).then(() => sleep(settings.delayMs));
  return result;
}

module.exports = { queueDm, settings };
