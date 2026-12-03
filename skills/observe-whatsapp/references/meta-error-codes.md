# Meta WhatsApp error codes you will see through Vibrate

Vibrate passes Meta's code through: in `error.code` of a `whatsapp.status` webhook event (as a string), and as `(#code)` inside a batch row's `error` and a `WHATSAPP_SEND_FAILED` hint. Hand-kept list of the codes seen in practice; Meta's own list is longer.

| Code | Meaning | What to do |
|---|---|---|
| 131026 | Message undeliverable: the number is not on WhatsApp, runs an old app, or blocked the business | Do not retry. Reach the person another way (SMS). Note: Meta sometimes revises a `failed` 131026 to `delivered` later, and Vibrate pushes that revision |
| 131047 | Re-engagement: more than 24 hours since the customer's last message | Send an approved template |
| 131049 | Meta's per-user marketing cap: the person received too many marketing templates recently | Not your fault; retry in a day or two, or use a utility template where it fits |
| 131056 | Pair rate limit: too many messages to the same person in a short time | Slow down for that recipient |
| 130429 | Throughput limit of the number | Spread the send over time |
| 131048 | Spam rate limit: low quality (blocks, reports) | Review content and audience; check `qualityRating` |
| 131042 | Business eligibility payment issue: the payment method on the WhatsApp Business account in Meta | Fix billing in Meta Business Manager; every send fails until then |
| 131031 | The WhatsApp Business account is locked | Meta support / the account owner |
| 131057 | WhatsApp Business account in maintenance / on hold | Wait; check Meta Business Manager |
| 131037 | Display name not approved yet | Wait for Meta's review of the display name |
| 131045 / 133010 | Number not registered on the Cloud API | Reconnect the number in the Vibrate app |
| 131005 / 10 / 200 | Permission denied for the token | Reconnect the number in the Vibrate app |
| 190 | Access token expired or revoked | Reconnect the number in the Vibrate app (`tokenStatus` will not be `valid`) |
| 131008 / 131009 | Missing / invalid parameter | Fix the request (variables, media link) |
| 131051 | Message type not supported | Use a supported type |
| 131052 | Media download failed: WhatsApp could not fetch your link | Make the link public https, a supported format and size |
| 131053 | Media upload failed | Retry; check file format and size |
| 131021 | Recipient is the sending number itself | Send to another number |
| 130497 | Messaging to this country is restricted for the business | Meta policy; cannot be fixed by retrying |
| 132000 | Template variable count mismatch | Send exactly one value per `{{n}}` |
| 132001 | Template does not exist in this language, or was deleted | List templates again |
| 132005 | Template text too long after filling variables | Shorten variable values |
| 132007 / 132012 | Template format / parameter format violation | Check variable content (no newlines or long whitespace runs in body variables) |
| 132015 | Template paused for low quality | Wait or use another template; see the template's status |
| 132016 | Template disabled | Create a new template |
| 131016 | Meta service unavailable | Retry with backoff |

Quality and limits: `GET /v1/whatsapp/numbers` returns `qualityRating` (GREEN / YELLOW / RED) and `messagingLimitTier` (TIER_250, TIER_1K, TIER_10K, TIER_100K, TIER_UNLIMITED: how many different people a number may start conversations with per 24 hours). Replies inside the 24-hour window do not count toward the tier.
