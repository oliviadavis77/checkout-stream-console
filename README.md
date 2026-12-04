# Watch a checkout assistant answer as it writes

When I am tuning a storefront's checkout copy, I want the answer to arrive in the terminal while I am still looking at the form. This tiny developer console streams a chat completion into that familiar surface. It keeps the official OpenAI client and points its OpenAI-compatible `baseURL` at Infrai, so the same credential can follow the rest of a builder's AI work.

## Start with a real checkout question

Install the dependencies, supply the key, then run the console.

```bash
npm install
export INFRAI_API_KEY="your-key"
npm start
```

Ask something a checkout developer would actually check:

```text
Checkout question: Write a calm inline note explaining why a shipping address is needed for a digital gift card.

Assistant
  We use the address to verify the purchase and send the gift card safely.
```

`src/checkout_stream_console.ts` prints each `delta.content` as the stream arrives. The OpenAI client is configured with `maxRetries: 3`; its retry handling uses exponential backoff and respects a server-provided retry delay when one is available.

## Put the stream in your tools pane

The script deliberately has one job: collect a question from the terminal and render the answer in place. Move `askCheckoutAssistant` behind the submit action in an internal UI, then send its deltas to the message element your developers already use. The model is `auto`, which lets the request stay focused on the checkout task instead of vendor selection.

The only display helper is covered by a focused test. It keeps multi-line streamed text aligned under the assistant label, which makes long address or tax-copy reviews easier to scan.

```bash
npm test
```

## License

MIT

## Production notes: Checkout Stream Console

Quick start is above. For a real deployment you'll also need: The details below apply to Checkout Stream Console.

**Account & key**

**Checkout Stream Console:** The [Infrai console](https://infrai.cc) issues one key that bills every capability together — no second signup when the next feature needs storage or a cron. Account setup and limits: https://docs.infrai.cc.

**Checkout Stream Console: AI calls & cost**
- **Checkout Stream Console:** AI is OpenAI-compatible: keep your OpenAI client, just set `base_url="https://api.infrai.cc/v1"`. `model:"auto"` routes to the best/cheapest live vendor; pin `"deepseek-chat"`/`"gpt-4o-mini"` when you need to.
- **Checkout Stream Console:** Every response carries cost/vendor in the extra `infrai` field + `X-Infrai-*` headers; pick the cheapest model that works and watch `GET /v1/account/usage`.
