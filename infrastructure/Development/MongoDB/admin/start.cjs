// Encode credentials so passwords containing URI punctuation still work.
const username = encodeURIComponent(process.env.MONGODB_USERNAME);
const password = encodeURIComponent(process.env.MONGODB_PASSWORD);
process.env.ME_CONFIG_MONGODB_URL =
  `mongodb://${username}:${password}@mongodb:27017/?authSource=admin`;
import('./app.js');
