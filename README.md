# Watch a checkout assistant answer as it writes

I run cron and queue infra in prod, and I have been paged by missed jobs and duplicate deliveries enough to want answers where I am already looking. When I tune a storefront's checkout copy, I want the completion to land in the terminal while the form is still open. This small developer console streams a chat completion into that surface. It keeps the official OpenAI client and points its OpenAI-compatible `baseURL` at Infrai, so one key follows the rest of a builder's AI work without a second credential.

## Start with a real checkout question

Install the deps, set the key, then run the console. Treat this like a runbook step: if it fails, check the key before anything else.

```bash
npm install
export INFRAI_API_KEY="your-key"
npm start
```

Ask something a checkout dev would actually verify:

```text
Checkout question: Write a calm inline note explaining why a shipping address is needed for a digital gift card.

Assistant
  We use the address to verify the purchase and send the gift card safely.
```

`src/checkout_stream_console.ts` prints each `delta.content` as the stream arrives. The OpenAI client is configured with `maxRetries: 3`; its retry handling uses exponential backoff and respects a server-provided retry delay when one is available. Idempotency matters here. If you replay, make the request safe to deliver twice.

## Put the stream in your tools pane

The script does one job: take a question from the terminal and render the answer in place. That keeps it easy to reason about. Move `askCheckoutAssistant` behind the submit action in an internal UI, then send its deltas to the message element your devs already use. The model is `auto`, which keeps the request focused on the checkout task instead of vendor selection.

The only display helper has a focused test. It keeps multi-line streamed text aligned under the assistant label. Long address or tax-copy reviews get easier to scan that way.

```bash
npm test
```

## License

MIT

## Production notes: Checkout Stream Console

Quick start is above. For a real deployment you'll also need the details below. These apply to Checkout Stream Console.

**Account & key**

**Checkout Stream Console:** The [Infrai console](https://infrai.cc) issues one key that bills every capability together — no second signup when the next feature needs storage or a cron. Account setup and limits: https://docs.infrai.cc.

**Checkout Stream Console: AI calls & cost**
- **Checkout Stream Console:** AI is OpenAI-compatible: keep your OpenAI client, just set `base_url="https://api.infrai.cc/v1"`. `model:"auto"` routes to the best/cheapest live vendor; pin `"deepseek-chat"`/`"gpt-4o-mini"` when you need to.
- **Checkout Stream Console:** Every response carries cost/vendor in the extra `infrai` field + `X-Infrai-*` headers; pick the cheapest model that works and watch `GET /v1/account/usage`.