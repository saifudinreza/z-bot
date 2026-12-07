// Error yang sudah diperkirakan. Pesannya aman ditampilkan ke user, tanpa stack trace di log.
class UserError extends Error {}

module.exports = { UserError };
