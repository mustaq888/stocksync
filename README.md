# StockSync

## Live demo

[Explore the public inventory showcase](https://stocksync-mustaq888.vercel.app/?demo=1). Browse a sample catalogue and movement history without signing in.

The [private operator workspace](https://stocksync-mustaq888.vercel.app/) connects to the hosted PostgreSQL database. The deployment owner can retrieve `STOCKSYNC_OPERATOR_PASSWORD` from Render.

Local warehouse prototype with a stock catalog, adjustment form and recent movement history. Java 21, Spring Boot MVC, Spring Data JPA/Hibernate, PostgreSQL, Flyway and React/TypeScript.

Start a PostgreSQL database named stocksync, set STOCKSYNC_DB_PASSWORD in the environment and run mvn spring-boot:run. In frontend, run npm ci and npm run dev. Use synthetic data. The local API defaults to loopback. The hosted workspace requires an operator password.

GET /api/items reads stock. GET /api/movements returns the latest 50 changes. POST /api/items/{sku}/adjustments accepts {"delta":-2}. A transaction locks the SKU, validates the new balance and writes the audit event atomically. Negative balances return 409, unknown SKUs return 404 and invalid or zero deltas return 400.
