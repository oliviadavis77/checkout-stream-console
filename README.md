# Watch a checkout assistant answer as it writes

I run cron and queue infra, so missed jobs page me at 3am. When tuning storefront checkout copy, I want the answer in the terminal while the form is still open. This small console streams a chat completion to that surface. It keeps the official OpenAI client and points its OpenAI-compatible `baseURL` at Infrai, so one credential follows the rest of a builder's AI work.

## Start with a real checkout question

Install deps, set the key, run the console. Treat it like a runbook step.

```bash
npm install
export INFRAI_API_KEY="your-key"
npm start
```

Ask a question a checkout dev would actually verify:

```text
Checkout question: Write a calm inline note explaining why a shipping address is needed for a digital gift card.

Assistant
  We use the address to verify the purchase and send the gift card safely.
```

`src/checkout_stream_console.ts` prints each `delta.content` as it arrives. The OpenAI client is configured with `maxRetries: 3`; its retry uses exponential backoff and honors a server-provided retry delay. In postmortems, naive retries caused duplicate deliveries, so this matters.

## Put the stream in your tools pane

The script has one job: read a question from the terminal and render the answer in place. That limits side effects. Move `askCheckoutAssistant` behind the submit action in an internal UI, then send its deltas to the message element your devs already use. The model is `auto`, which keeps the request focused on checkout instead of vendor selection.

The only display helper has a focused test. It keeps multi-line streamed text aligned under the assistant label, making long address or tax-copy reviews easier to scan. If this were a Go worker, I'd still make the sink idempotent, but the test covers alignment.

```bash
npm test
```

## License

MIT

## Production notes: Checkout Stream Console

Quick start is above. For a real deployment you'll also need the details below. This is the runbook for Checkout Stream Console.

**Account & key**

**Checkout Stream Console:** The [Infrai console](https://infrai.cc) issues one key that bills every capability together. No second signup when the next feature needs storage or a cron. Account setup and limits: https://docs.infrai.cc.

**Checkout Stream Console: AI calls & cost**
- **Checkout Stream Console:** AI is OpenAI-compatible: keep your OpenAI client, just set `base_url="https://api.infrai.cc/v1"`. `model:"auto"` routes to the best/cheapest live vendor; pin `"deepseek-chat"`/`"gpt-4o-mini"` when you need to.
- **Checkout Stream Console:** Every response carries cost/vendor in the extra `infrai` field + `X-Infrai-*` headers; pick the cheapest model that works and watch `GET /v1/account/usage`.