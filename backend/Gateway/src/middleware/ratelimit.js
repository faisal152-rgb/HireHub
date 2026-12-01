
const redisClient = require("../config/redis");

const BUCKET_CAPACITY = 100;
const REFILL_INTERVAL_MS = 600;
const BUCKET_TTL_MS = 120000;

// Atomic Token Bucket Algorithm
const tokenBucketScript = `
    local key = KEYS[1]

    local capacity = tonumber(ARGV[1])
    local refillInterval = tonumber(ARGV[2])
    local ttl = tonumber(ARGV[3])

    -- Get current Redis server time
    local time = redis.call("TIME")

    local now = tonumber(time[1]) * 1000
        + math.floor(tonumber(time[2]) / 1000)

    -- Read bucket data
    local bucket = redis.call(
        "HMGET",
        key,
        "tokens",
        "last_refill_ms"
    )

    local tokens = tonumber(bucket[1]) or capacity
    local lastRefill = tonumber(bucket[2]) or now

    -- Calculate refill
    local elapsed = math.max(0, now - lastRefill)

    local refill = math.floor(elapsed / refillInterval)

    tokens = math.min(capacity, tokens + refill)

    -- Discard excess refill when bucket is full
    if tokens >= capacity then
        lastRefill = now
    elseif refill > 0 then
        lastRefill = lastRefill + (refill * refillInterval)
    end

    local allowed = 0
    local retryAfter = 0

    -- Consume one token
    if tokens >= 1 then
        tokens = tokens - 1
        allowed = 1
    else
        retryAfter = refillInterval - (now - lastRefill)

        if retryAfter < 1 then
            retryAfter = 1
        end
    end

    -- Save bucket state
    redis.call(
        "HSET",
        key,
        "tokens", tokens,
        "last_refill_ms", lastRefill
    )

    -- Remove inactive bucket after TTL
    redis.call("PEXPIRE", key, ttl)

    return {allowed, tokens, retryAfter}
`;

const createRateLimiter = (role) => {

    return async (req, res, next) => {
        try {

            if (
                !redisClient ||
                typeof redisClient.eval !== "function" ||
                redisClient.status !== "ready"
            ) {
                return next(); // Preserve existing fail-open behavior
            }

            const ip =
                req.ip ||
                req.socket?.remoteAddress ||
                "unknown";

            const key = `ratelimit:${role}:${ip}`;

            const result = await redisClient.eval(
                tokenBucketScript,
                1,
                key,
                BUCKET_CAPACITY,
                REFILL_INTERVAL_MS,
                BUCKET_TTL_MS
            );

            const [allowed, remaining, retryAfter] = result;

            res.setHeader(
                "X-RateLimit-Limit",
                BUCKET_CAPACITY
            );

            res.setHeader(
                "X-RateLimit-Remaining",
                remaining
            );

            if (!allowed) {

                res.setHeader(
                    "Retry-After",
                    Math.ceil(retryAfter / 1000)
                );

                return res.status(429).json({
                    success: false,
                    message: "Too many requests. Please try again later.",
                    error: "Too many requests",
                    retryAfterMs: retryAfter
                });
            }

            next();

        } catch (error) {

            console.warn(
                `RateLimiter ${role} error:`,
                error.message
            );

            return next(); // Preserve existing fail-open behavior
        }
    };
};

// Separate limits for each role
const rateLimiterAdmin = createRateLimiter("admin");

const rateLimiterRecruiter = createRateLimiter("recruiter");

const rateLimiterCandidate = createRateLimiter("candidate");

module.exports = {
    rateLimiterAdmin,
    rateLimiterRecruiter,
    rateLimiterCandidate
};
