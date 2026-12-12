import { createApp } from "./app.js";
import { loadEnv } from "./config/env.js";

const config = loadEnv();
const app = createApp();

app.listen(config.port, () => {
  console.log(`Server listening on port ${config.port}`);
});
