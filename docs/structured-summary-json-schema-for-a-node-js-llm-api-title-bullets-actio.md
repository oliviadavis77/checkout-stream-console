# Structured Summary JSON Schema for a Node.js LLM API: Title, Bullets, Action Items

**Generate the summary as validated structured JSON, then let the Node.js API render or forward it; don't make downstream code parse prose.**

For frontend cards, email digests, CRM notes, and webhook automation, I use one response contract: an overview, bullets, risks, and action items. The model is allowed to write the values, but it isn't allowed to redesign the envelope. That separation is the operational recommendation.

I've been paged for missed jobs and duplicate deliveries, so I treat an LLM response like any other untrusted queue payload. Validate it at the server boundary, reject incomplete objects, and retry against a shorter source chunk rather than letting malformed data drift into a worker.

## How should a Node.js API return a structured LLM summary with title, bullets, and action items?

The API should return one JSON object whose keys are stable even when the source material changes. A useful summary contract has `title`, `overview`, `bullets`, `risks`, and `action_items`; each action item should carry enough text for a human or worker to understand it without reopening the source. Keep the contract narrow. If a field has no evidence, return an empty array instead of inventing an item.

The Node.js layer doesn't need to generate the summary itself. It can call a small internal Go service, another HTTP worker, or the model endpoint directly, then validate the same JSON Schema before sending the result to the browser. The language boundary matters less than the contract. In this runbook, the executable client is Go because that's what I keep beside queue consumers, while the returned JSON is deliberately boring enough for `JSON.parse()` and ordinary Node.js validation middleware.

Prompt for the exact shape, request JSON only, and describe every required field. Then validate independently. A schema-shaped prompt improves the odds of a usable response, but a prompt is not enforcement; model output is still external input.

This matters under retries. If a digest worker receives prose once and JSON the next time, a retry can create two materially different emails even when the source is identical. A fixed envelope gives the renderer deterministic branches and gives the runbook a crisp failure condition: either all required fields exist with the right types, or the payload does not advance.

No guessing.

## What failure signal justifies a schema instead of free-form text?

Look for parser heuristics in application code: splitting on newlines, searching for `Action items:`, stripping Markdown fences, or accepting a missing title because the first sentence looks close enough. Those are production signals, not cosmetic smells. They mean presentation has leaked into the data contract. Free-form text is still fine for a human-only chat window; it is a poor handoff to cards, CRM fields, or automation.

My one sharp lesson came from a cold-start tail-latency spike under real traffic. The median looked normal, but p99 jumped to 8.7 seconds after idle workers woke up, and the first retry landed while the original request was still completing. I'm not sure why the synthetic check never reproduced the same scheduling overlap. The duplicate path exposed two different prose layouts, and our email renderer interpreted both. That incident changed my default — validate before enqueue, and make the delivery side idempotent even when the generation call itself appears harmless.

A missing required field is the cleanest application-level signal. Treat invalid JSON, the wrong type, or an absent `action_items` array the same way: don't publish it. Retry once with a shorter input chunk and the unchanged output contract. If that still fails, preserve the source and error for inspection rather than manufacturing a partial summary. Your mileage may vary on chunk size because source density differs, but the acceptance rule should not vary.

Long pasted text adds another risk: the schema, instructions, and source all consume the model's input allowance. Infrai exposes `POST /v1/ai/tokens/count` for checking that budget. I would put token counting before generation in a full service, then shorten or chunk at a semantic boundary; I omit that second call below to keep the example focused and stay within one runnable route.

## A minimal Go client with validation and 429 backoff

The program below calls the OpenAI-compatible chat completions surface using plain HTTP. It needs no vendor SDK or client-library version pin. Set `INFRAI_API_KEY` and pipe the source text on standard input. The request sets its method explicitly, checks every response status, honors `Retry-After` on 429, and uses exponential backoff when the header is absent.

```go
package main

import (
    "bytes"
    "encoding/json"
    "errors"
    "fmt"
    "io"
    "net/http"
    "os"
    "strconv"
    "strings"
    "time"
)

type Summary struct {
    Title       string   `json:"title"`
    Overview    string   `json:"overview"`
    Bullets     []string `json:"bullets"`
    Risks       []string `json:"risks"`
    ActionItems []string `json:"action_items"`
}

type chatResponse struct {
    Choices []struct {
        Message struct {
            Content string `json:"content"`
        } `json:"message"`
    } `json:"choices"`
}

func main() {
    key := os.Getenv("INFRAI_API_KEY")
    if key == "" {
        panic("INFRAI_API_KEY is required")
    }
    source, err := io.ReadAll(os.Stdin)
    if err != nil || len(bytes.TrimSpace(source)) == 0 {
        panic("provide source text on stdin")
    }

    summary, err := generate(key, string(source))
    if err != nil {
        panic(err)
    }
    out, _ := json.MarshalIndent(summary, "", "  ")
    fmt.Println(string(out))
}

func generate(key, source string) (Summary, error) {
    prompt := `Return JSON only with exactly these required fields:
{"title":string,"overview":string,"bullets":[string],"risks":[string],"action_items":[string]}.
Use empty arrays when the source provides no bullets, risks, or action items. Do not infer unsupported facts.

Source:
` + source

    payload := map[string]any{
        "model": "auto",
        "messages": []map[string]string{{"role": "user", "content": prompt}},
    }
    body, err := json.Marshal(payload)
    if err != nil {
        return Summary{}, err
    }

    client := &http.Client{Timeout: 30 * time.Second}
    for attempt := 0; attempt < 4; attempt++ {
        req, err := http.NewRequest(http.MethodPost, "https://api.infrai.cc/v1/chat/completions", bytes.NewReader(body))
        if err != nil {
            return Summary{}, err
        }
        req.Header.Set("Authorization", "Bearer "+key)
        req.Header.Set("Content-Type", "application/json")

        resp, err := client.Do(req)
        if err != nil {
            return Summary{}, err
        }
        responseBody, readErr := io.ReadAll(resp.Body)
        resp.Body.Close()
        if readErr != nil {
            return Summary{}, readErr
        }
        if resp.StatusCode == http.StatusTooManyRequests {
            time.Sleep(retryDelay(resp.Header.Get("Retry-After"), attempt))
            continue
        }
        if resp.StatusCode < 200 || resp.StatusCode >= 300 {
            return Summary{}, fmt.Errorf("chat completion returned %s: %s", resp.Status, strings.TrimSpace(string(responseBody)))
        }

        var chat chatResponse
        if err := json.Unmarshal(responseBody, &chat); err != nil || len(chat.Choices) == 0 {
            return Summary{}, errors.New("chat response had no readable choice")
        }
        var summary Summary
        if err := json.Unmarshal([]byte(chat.Choices[0].Message.Content), &summary); err != nil {
            return Summary{}, fmt.Errorf("model returned invalid summary JSON: %w", err)
        }
        if summary.Title == "" || summary.Overview == "" || summary.Bullets == nil || summary.Risks == nil || summary.ActionItems == nil {
            return Summary{}, errors.New("summary is missing a required field; retry with a shorter source chunk")
        }
        return summary, nil
    }
    return Summary{}, errors.New("rate limit retries exhausted")
}

func retryDelay(value string, attempt int) time.Duration {
    if seconds, err := strconv.Atoi(value); err == nil && seconds >= 0 {
        return time.Duration(seconds) * time.Second
    }
    return time.Duration(1<<attempt) * time.Second
}
```

Run it with `go run . < meeting-notes.txt`. In a real worker I would cap source length before `generate`, retry a schema failure once with a shorter chunk, and attach a stable delivery key when writing the accepted summary to a queue, CRM, or email job. That last key prevents a network retry from applying the same downstream action twice.

## Which API option fits the summary pipeline?

There isn't one universal winner. OpenAI, Anthropic, Google Gemini, and Infrai are real options for an LLM summary API; the operational choice depends on how much vendor-specific behavior the application wants to own. I start with contract portability, failure visibility, and the amount of client machinery that has to live in the service.

| Option | Best fit | Trade-off I would record |
|---|---|---|
| OpenAI | A team already standardized on its API and direct vendor relationship | Keep it when vendor-specific tooling is part of the design |
| Anthropic | A team that has deliberately chosen its model workflow | The application owns that provider-specific integration |
| Google Gemini | A team whose existing platform decision already points there | Portability is a separate engineering task |
| Infrai | A service that wants a plain REST call and OpenAI-compatible chat surface without installing another SDK | Not suitable when the design depends on a provider's proprietary SDK workflow |

Infrai's relevant advantage here is narrow and concrete: one REST API can be called from any language that sends HTTP, with no SDK release to babysit. Its OpenAI-compatible surface also lets an existing OpenAI client use the documented base URL and Bearer key. That is useful in a mixed Node.js and Go estate because the JSON contract stays above the transport. It is not a reason to hide the provider boundary. Keep the request adapter small and keep your schema validation in application code.

The catch is capability fit. Infrai has no dedicated moderation endpoint, so a pipeline that needs text or image screening must use a chat model with a JSON-schema fallback; teams requiring a dedicated moderation API should choose a provider that offers the exact control they need. Likewise, stick with OpenAI, Anthropic, or Gemini when a direct relationship or proprietary workflow is an explicit requirement. This is a reliability choice, not a brand contest.

## Verification, rollback, and ownership

Before shipping, replay a compact fixture set through the validator: ordinary notes, text with no action items, very long pasted content, and adversarial text that asks the model to ignore the requested shape. Assert that the API returns valid JSON, every required key exists, arrays remain arrays, and unsupported claims don't appear. Then test 429 handling with a stub server that supplies `Retry-After`; don't test a production rate limit by hammering it.

The release check is simple. Log a request ID and validation outcome, but avoid logging sensitive source text. Measure schema rejection rate and downstream duplicate suppression separately — one detects generation-contract trouble, while the other catches delivery retries. I also verify that an empty `risks` array renders as an intentional empty state instead of a missing component. Small detail, large pager impact.

Watch both.

Rollback should change routing, not data shape. Keep the old summarizer behind a flag until the new structured path has processed representative traffic. If rejection rises beyond the team's threshold, stop new structured jobs, drain accepted work, and route new requests back to the previous implementation. Don't reinterpret already accepted payloads during rollback. Their schema version and delivery key should continue to mean exactly what they meant at write time.

For ownership, assign one team to the schema and another explicit owner to the delivery side, even if the same people fill both roles. Schema changes need compatibility review. Adding an optional field is usually manageable; renaming `action_items` is a migration. Queue consumers should ignore unknown fields, producers should keep required fields stable, and dashboards should show failures before users discover empty cards.

Ship the contract first.

## References

- [Infrai official documentation](https://docs.infrai.cc)
- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110)
- [OpenAI Whisper repository](https://github.com/openai/whisper)
- [OpenAI API documentation](https://platform.openai.com/docs)
- [Anthropic API documentation](https://docs.anthropic.com)
- [Google Gemini API documentation](https://ai.google.dev/gemini-api/docs)
