# Redis list caching

Set `REDIS_URL` in the API hosting environment or the server's local `.env` and restart the API. Use the connection URL supplied by the Redis provider, including `rediss://` when TLS is required. Keep the URL out of frontend variables and Git.

Use a different `REDIS_PREFIX` for each environment sharing a Redis instance. All API instances serving the same database must use the same prefix. The default is `jansevak:v1`.

The API caches sanitized community reports after authentication and public guest reviews for 60 seconds. It covers the first 20 six-item pages, including rating filters. Signed-in reviews with personal editing permissions bypass Redis. Responses over 512 KiB bypass storage. Writes rotate the affected list's version, allowing old keys to expire. If Redis loses connectivity, reads fall back to MongoDB. Other instances may see stale entries for up to 60 seconds if an invalidation cannot reach Redis.

My Issues, unread counts, login, permissions and admin sessions bypass this cache. Without `REDIS_URL`, the API runs with MongoDB alone.

Run `node --test cache.test.js` from the server directory. Set `TEST_REDIS_URL` to a disposable Redis instance to include the HTTP integration test.
