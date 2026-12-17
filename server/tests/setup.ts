import { env } from "../src/config/env";

// Safety net: never run the destructive test helpers against a real database.
if (!env.isTest) {
  throw new Error("Tests must run with NODE_ENV=test");
}
if (!/srm_test/.test(env.DATABASE_URL)) {
  throw new Error("Refusing to run tests against a non-test database");
}
